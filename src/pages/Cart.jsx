import { useState } from 'react';
import { Link } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import { useCart } from '../context/useCart';
import { BNA_WHATSAPP_NUMBER } from '../data/resourcesData';
import { createResourceOrder } from '../utils/bnaApi';
import { calculateCodDeliveryFee } from '../utils/cartMath';
import { preparePaymentSlipDataUrl, prepareStudentPhotoDataUrl } from '../utils/imageUpload';
import '../styles/ResourcesAndCart.css';

export default function Cart() {
  const { cartItems, totalBooks, subtotal, updateQuantity, removeFromCart, clearCart } = useCart();

  const [step, setStep] = useState(1);
  const [student, setStudent] = useState({
    fullName: '',
    grade: 'SSC II',
    whatsapp: '',
    email: '',
    address: '',
    paymentMethod: 'COD',
  });
  const [formError, setFormError] = useState('');
  const [orderReceipt, setOrderReceipt] = useState(null);
  const [studentPhoto, setStudentPhoto] = useState({ dataUrl: '', name: '' });
  const [paymentSlip, setPaymentSlip] = useState({ dataUrl: '', name: '', mime: '' });

  const activeBookCount = orderReceipt ? orderReceipt.totalBooks : totalBooks;
  const activeSubtotal = orderReceipt ? orderReceipt.subtotal : subtotal;
  const activeMethod = orderReceipt ? orderReceipt.student.paymentMethod : student.paymentMethod;
  const isCod = activeMethod === 'COD';
  const codDeliveryFee = isCod ? calculateCodDeliveryFee(activeBookCount) : 0;
  const totalAmount = activeSubtotal + codDeliveryFee;

  function handleStudentChange(e) {
    const { name, value } = e.target;
    setStudent((prev) => ({ ...prev, [name]: value }));
    if (formError) setFormError('');
  }

  function goToStep2() {
    if (cartItems.length === 0) return;
    setStep(2);
    window.scrollTo({ top: 220, behavior: 'smooth' });
  }

  async function handleStudentPhotoSelect(e) {
    const file = e.target.files?.[0];
    if (!file) {
      setStudentPhoto({ dataUrl: '', name: '' });
      return;
    }
    const res = await prepareStudentPhotoDataUrl(file);
    if (res.error) {
      setFormError(res.error);
      e.target.value = '';
      return;
    }
    setStudentPhoto({ dataUrl: res.dataUrl, name: res.name });
    if (formError) setFormError('');
  }

  async function handlePaymentSlipSelect(e) {
    const file = e.target.files?.[0];
    if (!file) {
      setPaymentSlip({ dataUrl: '', name: '', mime: '' });
      return;
    }
    const res = await preparePaymentSlipDataUrl(file);
    if (res.error) {
      setFormError(res.error);
      e.target.value = '';
      return;
    }
    setPaymentSlip({ dataUrl: res.dataUrl, name: res.name, mime: res.mime });
    if (formError) setFormError('');
  }

  function goToStep3(e) {
    e.preventDefault();
    if (!student.fullName.trim() || !student.whatsapp.trim() || !student.address.trim()) {
      setFormError('Please enter your Full Name, WhatsApp Number, and Hardcopy Delivery Address.');
      return;
    }

    const orderId = `BNA-${Date.now().toString().slice(-6)}`;
    const createdAt = new Date().toLocaleString('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const receiptCodFee =
      student.paymentMethod === 'COD' ? calculateCodDeliveryFee(totalBooks) : 0;

    const receiptObj = {
      orderId,
      createdAt,
      student: { ...student },
      items: cartItems.map((it) => ({ ...it, qty: Number(it.qty) || 1 })),
      totalBooks,
      subtotal,
      deliveryFee: receiptCodFee,
      totalAmount: subtotal + receiptCodFee,
      studentPhotoName: studentPhoto.name || '',
      paymentSlipName: paymentSlip.name || '',
      paymentSlipMime: paymentSlip.mime || '',
    };
    setOrderReceipt({
      ...receiptObj,
      studentPhotoPreview: studentPhoto.dataUrl || '',
      paymentSlipPreview: paymentSlip.mime?.startsWith('image/') ? paymentSlip.dataUrl : '',
    });
    createResourceOrder({
      ...receiptObj,
      studentPhotoDataUrl: studentPhoto.dataUrl || '',
      paymentSlipDataUrl: paymentSlip.dataUrl || '',
    }).catch(() => {});
    setStep(3);
    window.scrollTo({ top: 220, behavior: 'smooth' });
  }

  function buildWhatsAppUrl(receipt) {
    const isReceiptCod = receipt.student.paymentMethod === 'COD';
    const itemLines = receipt.items
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.title} (${item.grade} - ${item.subject}) × ${item.qty} = PKR ${
            Number(item.price) * Number(item.qty)
          }`
      )
      .join('\n');

    const deliveryLine = isReceiptCod
      ? `*Delivery Charges:* PKR ${receipt.deliveryFee}`
      : `*Delivery Charges:* Depends on driver`;

    const totalLine = isReceiptCod
      ? `*Grand Total: PKR ${receipt.totalAmount}*`
      : `*Books Total: PKR ${receipt.subtotal} + Delivery (Depends on driver)*`;

    const message = [
      `*BRILLIANCE NEXUS ACADEMY — HARDCOPY ORDER*`,
      `*Order ID:* ${receipt.orderId}`,
      `*Date:* ${receipt.createdAt}`,
      ``,
      `*Student & Delivery Details:*`,
      `• Name: ${receipt.student.fullName}`,
      `• Grade: ${receipt.student.grade}`,
      `• WhatsApp: ${receipt.student.whatsapp}`,
      `• Delivery Address: ${receipt.student.address}`,
      receipt.student.email ? `• Email: ${receipt.student.email}` : null,
      `• Payment Method: ${receipt.student.paymentMethod}`,
      ``,
      `*Ordered Hardcopies (${receipt.totalBooks} books):*`,
      itemLines,
      ``,
      `*Subtotal:* PKR ${receipt.subtotal}`,
      deliveryLine,
      totalLine,
      ``,
      `Please confirm my hardcopy dispatch.`,
    ]
      .filter(Boolean)
      .join('\n');

    return `https://wa.me/${BNA_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }

  function handleDownloadFormattedPdfSlip(receipt) {
    const isReceiptCod = receipt.student.paymentMethod === 'COD';
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 44;

    // Header bar
    doc.setFillColor(15, 52, 120);
    doc.rect(0, 0, pageW, 92, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text('Brilliance Nexus Academy', margin, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text('Official Hardcopy Resource Order & Payment Slip', margin, 62);

    doc.setFillColor(234, 179, 8);
    doc.roundedRect(pageW - margin - 148, 30, 148, 28, 14, 14, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`SLIP: ${String(receipt.orderId)}`, pageW - margin - 74, 48, { align: 'center' });

    // Metadata box
    let y = 122;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, pageW - margin * 2, 92, 8, 8, 'FD');

    const hasPhoto =
      typeof receipt.studentPhotoPreview === 'string' &&
      receipt.studentPhotoPreview.startsWith('data:image/');
    let leftTextX = margin + 16;
    if (hasPhoto) {
      const pSize = 58;
      const px = margin + 14;
      const py = y + 17;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(px - 2, py - 2, pSize + 4, pSize + 4, 4, 4, 'FD');
      try {
        doc.addImage(receipt.studentPhotoPreview, 'JPEG', px, py, pSize, pSize);
      } catch {
        // ignore invalid photo
      }
      leftTextX = px + pSize + 12;
    }

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    const leftLines = [
      `Student: ${String(receipt.student.fullName || '')}`,
      `Grade: ${String(receipt.student.grade || '')}`,
      `WhatsApp: ${String(receipt.student.whatsapp || '')}`,
      `Address: ${String(receipt.student.address || '').slice(0, hasPhoto ? 34 : 62)}`,
    ];
    const rightLines = [
      `Order ID: ${String(receipt.orderId || '')}`,
      `Date: ${String(receipt.createdAt || '')}`,
      `Payment: ${String(receipt.student.paymentMethod || '')}`,
      `Total Hardcopies: ${String(receipt.totalBooks || 0)}`,
    ];
    leftLines.forEach((line, i) => doc.text(line, leftTextX, y + 24 + i * 18));
    rightLines.forEach((line, i) => doc.text(line, pageW / 2 + 12, y + 24 + i * 18));

    // Items table header
    y += 120;
    doc.setFillColor(239, 246, 255);
    doc.rect(margin, y, pageW - margin * 2, 28, 'F');
    doc.setTextColor(15, 52, 120);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('#', margin + 10, y + 18);
    doc.text('Hardcopy Resource', margin + 32, y + 18);
    doc.text('Qty', pageW - margin - 165, y + 18, { align: 'right' });
    doc.text('Price', pageW - margin - 95, y + 18, { align: 'right' });
    doc.text('Total', pageW - margin - 12, y + 18, { align: 'right' });

    y += 28;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    receipt.items.forEach((item, idx) => {
      if (y > 740) {
        doc.addPage();
        y = 56;
      }
      const lineTotal = Number(item.price || 0) * Number(item.qty || 1);
      doc.setFont('helvetica', 'bold');
      doc.text(String(idx + 1), margin + 10, y + 18);
      doc.text(String(item.title || '').slice(0, 46), margin + 32, y + 18);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `${String(item.category || '')} · ${String(item.grade || '')} · ${String(item.subject || '')}`.slice(0, 62),
        margin + 32,
        y + 32
      );
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(10);
      doc.text(String(item.qty || 1), pageW - margin - 165, y + 18, { align: 'right' });
      doc.text(`PKR ${Number(item.price || 0)}`, pageW - margin - 95, y + 18, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(`PKR ${lineTotal}`, pageW - margin - 12, y + 18, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 40, pageW - margin, y + 40);
      y += 42;
    });

    // Totals summary
    y += 22;
    const sumW = 240;
    const sumX = pageW - margin - sumW;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(sumX, y, sumW, 86, 8, 8, 'FD');

    const deliveryDisplay = isReceiptCod ? `PKR ${receipt.deliveryFee}` : 'By rider';
    const grandTotalDisplay = isReceiptCod
      ? `PKR ${receipt.totalAmount}`
      : `PKR ${receipt.subtotal} + Delivery`;

    doc.setFontSize(10);
    doc.text('Books Subtotal:', sumX + 14, y + 24);
    doc.setFont('helvetica', 'bold');
    doc.text(`PKR ${receipt.subtotal}`, sumX + sumW - 14, y + 24, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text('Delivery Fee:', sumX + 14, y + 44);
    doc.setFont('helvetica', 'bold');
    doc.text(deliveryDisplay, sumX + sumW - 14, y + 44, { align: 'right' });
    doc.line(sumX + 14, y + 54, sumX + sumW - 14, y + 54);
    doc.setTextColor(15, 52, 120);
    doc.setFontSize(11.5);
    doc.text('Total:', sumX + 14, y + 73);
    doc.text(grandTotalDisplay, sumX + sumW - 14, y + 73, { align: 'right' });

    // Footer note
    y += 118;
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      'Please share this PDF slip with Brilliance Nexus Academy on WhatsApp to confirm your hardcopy dispatch.',
      margin,
      Math.min(y, 790)
    );

    const safeFileId = String(receipt.orderId || 'order').replace(/[^a-zA-Z0-9_-]/g, '');
    doc.save(`BNA-Order-Slip-${safeFileId}.pdf`);
  }

  return (
    <main className="bna-res-page">
      <section className="bna-res-hero bna-cart-hero">
        <div className="bna-res-container">
          <div className="bna-res-badge">
            <i className="fa-solid fa-truck-fast" aria-hidden="true"></i>
            <span>Hardcopy Delivery Checkout</span>
          </div>

          <h1 className="bna-res-hero-title">Your Hardcopy Cart</h1>

          <p className="bna-res-hero-subtitle">
            Adjust quantities for your printed AKU-EB study notes, enter your delivery and payment
            details, and complete your order via WhatsApp with an instant downloadable PDF payment slip.
          </p>
        </div>
      </section>

      <section className="bna-cart-section">
        <div className="bna-res-container">
          <div className="bna-stepper" aria-label="Checkout Progress">
            <div className={`bna-step-item ${step >= 1 ? 'is-active' : ''} ${step > 1 ? 'is-done' : ''}`}>
              <div className="bna-step-circle">{step > 1 ? '✓' : '1'}</div>
              <div>
                <strong>Review Your Bill</strong>
                <small>Quantities &amp; book total</small>
              </div>
            </div>

            <div className={`bna-step-line ${step >= 2 ? 'is-filled' : ''}`}></div>

            <div className={`bna-step-item ${step >= 2 ? 'is-active' : ''} ${step > 2 ? 'is-done' : ''}`}>
              <div className="bna-step-circle">{step > 2 ? '✓' : '2'}</div>
              <div>
                <strong>Student Details</strong>
                <small>Address &amp; COD / Online</small>
              </div>
            </div>

            <div className={`bna-step-line ${step >= 3 ? 'is-filled' : ''}`}></div>

            <div className={`bna-step-item ${step >= 3 ? 'is-active' : ''}`}>
              <div className="bna-step-circle">3</div>
              <div>
                <strong>Payment &amp; Slip</strong>
                <small>WhatsApp &amp; PDF receipt</small>
              </div>
            </div>
          </div>

          {cartItems.length === 0 && !orderReceipt ? (
            <div className="bna-res-empty bna-cart-empty">
              <i className="fa-solid fa-cart-arrow-down" aria-hidden="true"></i>
              <h3>Your hardcopy cart is empty</h3>
              <p>Add AKU-EB study notes, formula sheets, or revision guides to place a hardcopy order.</p>
              <Link to="/resources" className="bna-res-btn-cart">
                <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> Browse Resources
              </Link>
            </div>
          ) : (
            <div className="bna-cart-layout">
              <div className="bna-cart-main-card">
                {step === 1 && (
                  <div>
                    <div className="bna-cart-card-head">
                      <h2>1. Review Your Bill</h2>
                      <Link to="/resources" className="bna-cart-add-more">
                        + Add More Hardcopies
                      </Link>
                    </div>

                    <div className="bna-cart-item-list">
                      {cartItems.map((item) => {
                        const qty = Number(item.qty) || 1;
                        const rowTotal = Number(item.price || 0) * qty;

                        return (
                          <div key={item.id} className="bna-cart-item-row">
                            <div className="bna-cart-item-info">
                              <div className="bna-res-card-icon">
                                <i className="fa-solid fa-book" aria-hidden="true"></i>
                              </div>
                              <div>
                                <span className="bna-res-cat-tag">{item.category}</span>
                                <h4>{item.title}</h4>
                                <small>
                                  {item.grade} • {item.subject} • PKR {item.price} each
                                </small>
                              </div>
                            </div>

                            <div className="bna-cart-item-right">
                              <div className="bna-qty-panel" aria-label={`Quantity for ${item.title}`}>
                                <button
                                  type="button"
                                  className="bna-qty-btn"
                                  onClick={() => updateQuantity(item.id, qty - 1)}
                                  aria-label="Decrease quantity"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  className="bna-qty-input"
                                  value={qty}
                                  onChange={(e) => updateQuantity(item.id, e.target.value)}
                                  aria-label="Quantity"
                                />
                                <button
                                  type="button"
                                  className="bna-qty-btn"
                                  onClick={() => updateQuantity(item.id, qty + 1)}
                                  aria-label="Increase quantity"
                                >
                                  +
                                </button>
                              </div>

                              <strong className="bna-cart-item-price">PKR {rowTotal}</strong>

                              <button
                                type="button"
                                className="bna-cart-remove-btn"
                                onClick={() => removeFromCart(item.id)}
                                aria-label={`Remove ${item.title}`}
                              >
                                <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="bna-cart-nav-row is-end">
                      <button type="button" className="bna-res-btn-cart" onClick={goToStep2}>
                        Proceed to Student Details{' '}
                        <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <form onSubmit={goToStep3}>
                    <div className="bna-cart-card-head">
                      <h2>2. Student Details</h2>
                      <span>Hardcopy delivery info &amp; payment preference</span>
                    </div>

                    {formError && <div className="bna-cart-error">{formError}</div>}

                    <div className="bna-cart-form-grid">
                      <div className="bna-cart-field">
                        <label htmlFor="st-name">Student Full Name *</label>
                        <input
                          id="st-name"
                          name="fullName"
                          type="text"
                          required
                          value={student.fullName}
                          onChange={handleStudentChange}
                          placeholder="e.g. Ayesha Khan"
                        />
                      </div>

                      <div className="bna-cart-field">
                        <label htmlFor="st-grade">Grade / Level *</label>
                        <select
                          id="st-grade"
                          name="grade"
                          value={student.grade}
                          onChange={handleStudentChange}
                        >
                          <option value="SSC I">SSC I</option>
                          <option value="SSC II">SSC II</option>
                          <option value="HSSC I">HSSC I</option>
                          <option value="HSSC II">HSSC II</option>
                        </select>
                      </div>

                      <div className="bna-cart-field">
                        <label htmlFor="st-wa">WhatsApp Number *</label>
                        <input
                          id="st-wa"
                          name="whatsapp"
                          type="tel"
                          required
                          value={student.whatsapp}
                          onChange={handleStudentChange}
                          placeholder="e.g. 0300-1234567"
                        />
                      </div>

                      <div className="bna-cart-field">
                        <label htmlFor="st-email">Email Address (Optional)</label>
                        <input
                          id="st-email"
                          name="email"
                          type="email"
                          value={student.email}
                          onChange={handleStudentChange}
                          placeholder="student@example.com"
                        />
                      </div>

                      <div className="bna-cart-field is-full">
                        <label htmlFor="st-address">Hardcopy Delivery Address *</label>
                        <input
                          id="st-address"
                          name="address"
                          type="text"
                          required
                          value={student.address}
                          onChange={handleStudentChange}
                          placeholder="House / Street / Sector / City for hardcopy delivery"
                        />
                      </div>

                      <div className="bna-cart-field">
                        <label htmlFor="st-method">Preferred Payment Method *</label>
                        <select
                          id="st-method"
                          name="paymentMethod"
                          value={student.paymentMethod}
                          onChange={handleStudentChange}
                        >
                          <option value="COD">COD</option>
                          <option value="Online Payment">Online Payment</option>
                        </select>
                      </div>

                      <div className="bna-cart-field">
                        <label>Delivery Charges</label>
                        <div className="bna-cod-hint">
                          {student.paymentMethod === 'COD' ? (
                            <>
                              <strong>PKR {calculateCodDeliveryFee(totalBooks)}</strong>
                              <small>
                                1: 250 · 2: 350 · 3: 450 · 4: 600 · 5+: 800 + 200/extra
                              </small>
                            </>
                          ) : (
                            <strong>Depends on driver</strong>
                          )}
                        </div>
                      </div>

                      <div className="bna-cart-field">
                        <label>Student Photo (Optional)</label>
                        {studentPhoto.dataUrl ? (
                          <div className="bna-cart-upload-preview">
                            <img src={studentPhoto.dataUrl} alt="Student photo preview" />
                            <div className="bna-cart-upload-meta">
                              <strong>{studentPhoto.name || 'Photo attached'}</strong>
                              <button
                                type="button"
                                className="bna-cart-upload-clear"
                                onClick={() => setStudentPhoto({ dataUrl: '', name: '' })}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label className="bna-cart-upload-box">
                            <i className="fa-solid fa-camera" aria-hidden="true"></i>
                            <span>Upload JPG / PNG / WebP</span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp"
                              hidden
                              onChange={handleStudentPhotoSelect}
                            />
                          </label>
                        )}
                      </div>

                      <div className="bna-cart-field">
                        <label>
                          {student.paymentMethod === 'Online Payment'
                            ? 'Payment Slip / Screenshot (Recommended)'
                            : 'Payment / Reference Slip (Optional)'}
                        </label>
                        {paymentSlip.dataUrl ? (
                          <div className="bna-cart-upload-preview">
                            {paymentSlip.mime?.startsWith('image/') ? (
                              <img src={paymentSlip.dataUrl} alt="Payment slip preview" />
                            ) : (
                              <div className="bna-cart-upload-pdf-icon" aria-hidden="true">
                                <i className="fa-solid fa-file-pdf"></i>
                              </div>
                            )}
                            <div className="bna-cart-upload-meta">
                              <strong>{paymentSlip.name || 'Slip attached'}</strong>
                              <button
                                type="button"
                                className="bna-cart-upload-clear"
                                onClick={() => setPaymentSlip({ dataUrl: '', name: '', mime: '' })}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label className="bna-cart-upload-box">
                            <i className="fa-solid fa-receipt" aria-hidden="true"></i>
                            <span>Upload Image or PDF Slip</span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,.pdf"
                              hidden
                              onChange={handlePaymentSlipSelect}
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    <div className="bna-cart-nav-row">
                      <button
                        type="button"
                        className="bna-res-btn-preview"
                        onClick={() => setStep(1)}
                      >
                        <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to Bill
                      </button>

                      <button type="submit" className="bna-res-btn-cart">
                        Generate Slip &amp; Continue to Payment{' '}
                        <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                      </button>
                    </div>
                  </form>
                )}

                {step === 3 && orderReceipt && (
                  <div className="bna-payment-step">
                    <div className="bna-cart-card-head">
                      <h2>3. Payment &amp; Official Slip</h2>
                      <span className="bna-order-badge">Order ID: {orderReceipt.orderId}</span>
                    </div>

                    <div className="bna-slip-preview-box">
                      <div className="bna-slip-preview-top">
                        <div>
                          <strong>Brilliance Nexus Academy — Hardcopy Slip</strong>
                          <small>
                            {orderReceipt.createdAt} • {orderReceipt.student.paymentMethod}
                          </small>
                        </div>
                        <span className="bna-res-price-pill">
                          {orderReceipt.student.paymentMethod === 'COD'
                            ? `PKR ${orderReceipt.totalAmount}`
                            : `PKR ${orderReceipt.subtotal} + Driver`}
                        </span>
                      </div>

                      <div className="bna-slip-student-summary">
                        <div className="bna-slip-student-row">
                          {orderReceipt.studentPhotoPreview && (
                            <img
                              src={orderReceipt.studentPhotoPreview}
                              alt={orderReceipt.student.fullName}
                              className="bna-slip-student-thumb"
                            />
                          )}
                          <div>
                            <p>
                              <strong>Student:</strong> {orderReceipt.student.fullName} (
                              {orderReceipt.student.grade}) • <strong>WhatsApp:</strong>{' '}
                              {orderReceipt.student.whatsapp}
                            </p>
                            <p>
                              <strong>Address:</strong> {orderReceipt.student.address}
                            </p>
                            {orderReceipt.paymentSlipName && (
                              <p>
                                <strong>Payment Slip:</strong> {orderReceipt.paymentSlipName} (attached)
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      <ul className="bna-slip-items-mini">
                        {orderReceipt.items.map((it) => (
                          <li key={it.id}>
                            <span>
                              {it.title} × {it.qty}
                            </span>
                            <strong>PKR {Number(it.price) * Number(it.qty)}</strong>
                          </li>
                        ))}
                        <li>
                          <span>Delivery Charges</span>
                          <strong>
                            {orderReceipt.student.paymentMethod === 'COD'
                              ? `PKR ${orderReceipt.deliveryFee}`
                              : 'Depends on driver'}
                          </strong>
                        </li>
                      </ul>
                    </div>

                    <p className="bna-payment-note">
                      Download your formatted PDF slip for satisfaction and records, then click{' '}
                      <strong>Send Order on WhatsApp</strong> to send the automated order details to
                      Brilliance Nexus Academy.
                    </p>

                    <div className="bna-payment-actions">
                      <button
                        type="button"
                        className="bna-res-btn-preview bna-slip-pdf-btn"
                        onClick={() => handleDownloadFormattedPdfSlip(orderReceipt)}
                      >
                        <i className="fa-solid fa-file-pdf" aria-hidden="true"></i> Download / Print PDF Slip
                      </button>

                      <a
                        href={buildWhatsAppUrl(orderReceipt)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bna-whatsapp-pay-btn"
                        onClick={() => clearCart()}
                      >
                        <i className="fa-brands fa-whatsapp" aria-hidden="true"></i> Send Order on WhatsApp
                      </a>
                    </div>

                    <div className="bna-cart-nav-row">
                      <button
                        type="button"
                        className="bna-res-btn-preview"
                        onClick={() => setStep(2)}
                      >
                        <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> Edit Details
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <aside className="bna-cart-summary-card" aria-label="Order Summary">
                <h3>Hardcopy Summary</h3>

                <div className="bna-summary-lines">
                  <div className="bna-summary-row">
                    <span>Total Books ({activeBookCount})</span>
                    <strong>PKR {activeSubtotal}</strong>
                  </div>
                  <div className="bna-summary-row">
                    <span>Payment Method</span>
                    <strong>{activeMethod}</strong>
                  </div>
                  <div className="bna-summary-row">
                    <span>Delivery Charges</span>
                    <strong>{isCod ? `PKR ${codDeliveryFee}` : 'Depends on driver'}</strong>
                  </div>
                </div>

                <div className="bna-summary-total">
                  <span>Total Bill</span>
                  <strong>
                    {isCod ? `PKR ${totalAmount}` : `PKR ${activeSubtotal} + Driver`}
                  </strong>
                </div>

                <div className="bna-summary-guarantee">
                  <i className="fa-solid fa-truck" aria-hidden="true"></i>
                  <span>Hardcopy Delivery Only • Printed AKU-EB Material</span>
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}