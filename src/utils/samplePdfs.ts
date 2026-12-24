import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type SamplePdfKind = 'agreement' | 'intake' | 'blank';

export interface GeneratedSample {
  name: string;
  bytes: Uint8Array;
}

/**
 * Generates clean, realistic sample PDFs entirely in the browser using pdf-lib
 * so users can immediately try live writing, form-filling, checking, and signing.
 */
export async function generateSamplePdf(kind: SamplePdfKind): Promise<GeneratedSample> {
  const pdfDoc = await PDFDocument.create();
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);

  const ink = rgb(0.08, 0.1, 0.14);
  const muted = rgb(0.38, 0.43, 0.5);
  const rule = rgb(0.82, 0.85, 0.89);
  const accent = rgb(0.11, 0.31, 0.85);
  const fillTint = rgb(0.96, 0.97, 0.985);

  if (kind === 'blank') {
    pdfDoc.addPage([612, 792]); // US Letter
    const bytes = await pdfDoc.save();
    return { name: 'Untitled-Document.pdf', bytes };
  }

  if (kind === 'intake') {
    const page = pdfDoc.addPage([612, 792]);
    const form = pdfDoc.getForm();
    const { width, height } = page.getSize();

    // Header band
    page.drawRectangle({ x: 0, y: height - 92, width, height: 92, color: fillTint });
    page.drawLine({ start: { x: 0, y: height - 92 }, end: { x: width, y: height - 92 }, thickness: 1, color: rule });

    page.drawText('VENDOR & TAXPAYER INTAKE FORM', {
      x: 48,
      y: height - 44,
      size: 16,
      font: sansBold,
      color: ink,
    });
    page.drawText('Form V-104  |  Complete fillable fields or write directly anywhere on the page', {
      x: 48,
      y: height - 64,
      size: 9.5,
      font: sans,
      color: muted,
    });

    let y = height - 130;

    // Section 1
    page.drawText('1. Legal Entity Details', { x: 48, y, size: 11.5, font: sansBold, color: accent });
    y -= 24;

    const addTextField = (label: string, name: string, fx: number, fy: number, fw: number, fh = 24) => {
      page.drawText(label, { x: fx, y: fy + fh + 5, size: 8.5, font: sansBold, color: muted });
      page.drawRectangle({ x: fx, y: fy, width: fw, height: fh, borderColor: rule, borderWidth: 1, color: rgb(1, 1, 1) });
      const field = form.createTextField(name);
      field.addToPage(page, { x: fx + 2, y: fy + 2, width: fw - 4, height: fh - 4, borderWidth: 0 });
    };

    addTextField('Full Legal Name or Business Name', 'legal_name', 48, y - 24, 330);
    addTextField('Tax ID / EIN', 'tax_id', 394, y - 24, 170);
    y -= 66;

    addTextField('Street Address', 'street_address', 48, y - 24, 516);
    y -= 66;

    addTextField('City', 'city', 48, y - 24, 210);
    addTextField('State / Province', 'state', 274, y - 24, 130);
    addTextField('Postal Code', 'postal_code', 420, y - 24, 144);
    y -= 74;

    // Section 2: Tax classification checkboxes
    page.drawText('2. Entity Classification (Check one)', { x: 48, y, size: 11.5, font: sansBold, color: accent });
    y -= 28;

    const classes = [
      { id: 'class_individual', label: 'Individual / Sole Proprietor' },
      { id: 'class_llc', label: 'Limited Liability Company (LLC)' },
      { id: 'class_corp', label: 'C Corporation / S Corporation' },
      { id: 'class_partnership', label: 'Partnership / Non-Profit' },
    ];

    classes.forEach((cls, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 48 + col * 260;
      const cy = y - row * 28;
      const cb = form.createCheckBox(cls.id);
      cb.addToPage(page, { x: cx, y: cy, width: 14, height: 14, borderColor: muted, borderWidth: 1 });
      page.drawText(cls.label, { x: cx + 22, y: cy + 3, size: 10, font: sans, color: ink });
    });

    y -= 84;

    // Section 3: Banking / Remittance Notes (plain lines for freehand text tool)
    page.drawText('3. Remittance Contact & Payment Instructions', { x: 48, y, size: 11.5, font: sansBold, color: accent });
    y -= 24;

    addTextField('Accounts Receivable Email', 'billing_email', 48, y - 24, 290);
    addTextField('Phone Number', 'billing_phone', 354, y - 24, 210);
    y -= 68;

    page.drawText('Additional Notes (use the Text tool to type below)', { x: 48, y, size: 8.5, font: sansBold, color: muted });
    page.drawRectangle({ x: 48, y: y - 74, width: 516, height: 66, borderColor: rule, borderWidth: 1, color: fillTint });

    // Section 4: Signature block
    y -= 120;
    page.drawLine({ start: { x: 48, y: y + 26 }, end: { x: 564, y: y + 26 }, thickness: 0.75, color: rule });
    page.drawText('4. Certification & Authorized Signature', { x: 48, y: y + 6, size: 11.5, font: sansBold, color: accent });
    page.drawText(
      'Under penalties of perjury, I certify that the information provided on this form is accurate and complete.',
      { x: 48, y: y - 14, size: 9, font: sans, color: muted }
    );

    const sigY = y - 72;
    page.drawLine({ start: { x: 48, y: sigY }, end: { x: 350, y: sigY }, thickness: 1, color: ink });
    page.drawText('Authorized Signature (use Sign tool)', { x: 48, y: sigY - 14, size: 8.5, font: sans, color: muted });

    page.drawLine({ start: { x: 390, y: sigY }, end: { x: 564, y: sigY }, thickness: 1, color: ink });
    page.drawText('Date (use Date tool)', { x: 390, y: sigY - 14, size: 8.5, font: sans, color: muted });

    const bytes = await pdfDoc.save();
    return { name: 'Vendor-Tax-Intake-Form.pdf', bytes };
  }

  // Default: 2-page Freelance Service Agreement
  const p1 = pdfDoc.addPage([612, 792]);
  const form = pdfDoc.getForm();
  const { height } = p1.getSize();

  p1.drawText('INDEPENDENT SERVICE AGREEMENT', {
    x: 54,
    y: height - 64,
    size: 18,
    font: sansBold,
    color: ink,
  });
  p1.drawText('Document Ref: SA-2026-041  |  Standard Mutual Consulting Terms', {
    x: 54,
    y: height - 84,
    size: 9.5,
    font: sans,
    color: muted,
  });
  p1.drawLine({ start: { x: 54, y: height - 98 }, end: { x: 558, y: height - 98 }, thickness: 1.2, color: ink });

  let y = height - 134;
  p1.drawText(
    'This Independent Service Agreement ("Agreement") is entered into as of the Effective Date listed',
    { x: 54, y, size: 10.5, font: serif, color: ink }
  );
  y -= 17;
  p1.drawText('below by and between the Client and Consultant identified in Section 1.', {
    x: 54,
    y,
    size: 10.5,
    font: serif,
    color: ink,
  });

  y -= 34;
  p1.drawText('1. Parties & Project Schedule', { x: 54, y, size: 12, font: sansBold, color: ink });
  y -= 28;

  const drawRowField = (label: string, name: string, ry: number) => {
    p1.drawText(label, { x: 54, y: ry + 6, size: 10, font: sansBold, color: muted });
    p1.drawLine({ start: { x: 196, y: ry }, end: { x: 558, y: ry }, thickness: 0.9, color: rule });
    const tf = form.createTextField(name);
    tf.addToPage(p1, { x: 198, y: ry + 2, width: 358, height: 20, borderWidth: 0 });
  };

  drawRowField('Effective Date:', 'effective_date', y);
  y -= 34;
  drawRowField('Client Name:', 'client_name', y);
  y -= 34;
  drawRowField('Consultant Name:', 'consultant_name', y);
  y -= 34;
  drawRowField('Project Title:', 'project_title', y);
  y -= 34;
  drawRowField('Total Fee (USD):', 'total_fee', y);

  y -= 48;
  p1.drawText('2. Scope of Deliverables', { x: 54, y, size: 12, font: sansBold, color: ink });
  y -= 20;
  p1.drawText(
    'Consultant agrees to deliver design, engineering, and documentation milestones as outlined below.',
    { x: 54, y, size: 10.5, font: serif, color: ink }
  );
  y -= 22;

  const items = [
    { id: 'deliv_discovery', text: 'Phase 1: Discovery Audit & Technical Specification' },
    { id: 'deliv_prototype', text: 'Phase 2: Interactive Prototype & Design System' },
    { id: 'deliv_handover', text: 'Phase 3: Production Implementation & QA Handover' },
  ];
  items.forEach((item) => {
    const cb = form.createCheckBox(item.id);
    cb.addToPage(p1, { x: 58, y: y - 4, width: 13, height: 13, borderColor: muted, borderWidth: 1 });
    p1.drawText(item.text, { x: 80, y: y - 1, size: 10, font: sans, color: ink });
    y -= 26;
  });

  y -= 22;
  p1.drawText('3. Confidentiality & Intellectual Property', { x: 54, y, size: 12, font: sansBold, color: ink });
  y -= 20;
  const clauses = [
    'All deliverables created specifically for Client under this Agreement shall transfer to Client',
    'upon receipt of full payment. Both parties agree to keep proprietary business materials strictly',
    'confidential for a period of three (3) years following completion of services.',
  ];
  clauses.forEach((line) => {
    p1.drawText(line, { x: 54, y, size: 10.5, font: serif, color: ink });
    y -= 17;
  });

  p1.drawText('Page 1 of 2', { x: 505, y: 36, size: 8.5, font: sans, color: muted });

  // Page 2: Execution & Signatures
  const p2 = pdfDoc.addPage([612, 792]);
  let y2 = height - 68;
  p2.drawText('4. Payment Terms & Special Conditions', { x: 54, y: y2, size: 12, font: sansBold, color: ink });
  y2 -= 20;
  p2.drawText(
    'Invoices are payable within fifteen (15) calendar days of receipt. Write any custom amendments below:',
    { x: 54, y: y2, size: 10.5, font: serif, color: ink }
  );

  y2 -= 20;
  for (let l = 0; l < 4; l++) {
    const ly = y2 - l * 30;
    p2.drawLine({ start: { x: 54, y: ly - 18 }, end: { x: 558, y: ly - 18 }, thickness: 0.75, color: rule });
  }

  y2 -= 170;
  p2.drawText('5. Execution & Signatures', { x: 54, y: y2, size: 12, font: sansBold, color: ink });
  y2 -= 20;
  p2.drawText(
    'IN WITNESS WHEREOF, the parties have executed this Agreement on the dates indicated below.',
    { x: 54, y: y2, size: 10.5, font: serif, color: ink }
  );

  // Two signature columns
  const sigTop = y2 - 74;
  // Client
  p2.drawText('CLIENT REPRESENTATIVE', { x: 54, y: sigTop + 34, size: 8.5, font: sansBold, color: muted });
  p2.drawLine({ start: { x: 54, y: sigTop - 26 }, end: { x: 274, y: sigTop - 26 }, thickness: 1, color: ink });
  p2.drawText('Signature', { x: 54, y: sigTop - 40, size: 8.5, font: sans, color: muted });

  p2.drawLine({ start: { x: 54, y: sigTop - 78 }, end: { x: 274, y: sigTop - 78 }, thickness: 0.85, color: rule });
  p2.drawText('Printed Name & Date', { x: 54, y: sigTop - 92, size: 8.5, font: sans, color: muted });

  // Consultant
  p2.drawText('CONSULTANT', { x: 330, y: sigTop + 34, size: 8.5, font: sansBold, color: muted });
  p2.drawLine({ start: { x: 330, y: sigTop - 26 }, end: { x: 558, y: sigTop - 26 }, thickness: 1, color: ink });
  p2.drawText('Signature', { x: 330, y: sigTop - 40, size: 8.5, font: sans, color: muted });

  p2.drawLine({ start: { x: 330, y: sigTop - 78 }, end: { x: 558, y: sigTop - 78 }, thickness: 0.85, color: rule });
  p2.drawText('Printed Name & Date', { x: 330, y: sigTop - 92, size: 8.5, font: sans, color: muted });

  p2.drawText('Page 2 of 2', { x: 505, y: 36, size: 8.5, font: sans, color: muted });

  const bytes = await pdfDoc.save();
  return { name: 'Independent-Service-Agreement.pdf', bytes };
}
