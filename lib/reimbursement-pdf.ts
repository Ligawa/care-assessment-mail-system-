import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import fs from 'node:fs/promises'
import path from 'node:path'
import { formatLongDate } from './offer-letter-pdf'
import type { ReimbursementInput } from './reimbursement-schema'

/**
 * Reimbursement form — professional block format.
 *
 * Page 1: claimant details block, numbered expenses table
 * (No. | Item | Description | Amount | Currency | Receipt attached),
 * total row, supporting-documents checklist and claim instructions.
 * Then: claimant declaration, bank-details block, HR approval
 * block and the organisation stamp. Letterhead and footer on every page.
 * All text is wrapped to its column; nothing is drawn over anything else.
 */

type Item = { item: string; description: string; amount?: number }

const PAGE: [number, number] = [595.28, 841.89] // A4
const LEFT = 48
const RIGHT = 547
const WIDTH = RIGHT - LEFT
const TOP = 738
const BOTTOM = 64

export async function buildReimbursementPdf(
  input: Omit<ReimbursementInput, 'submissionId'> & { reference: string; issueDate: Date },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const logo = await pdf.embedPng(await fs.readFile(path.join(process.cwd(), 'public/care-logo.png')))
  const stamp = await pdf.embedPng(await fs.readFile(path.join(process.cwd(), 'public/care-stamp.png')))

  const navy = rgb(0.04, 0.16, 0.34)
  const orange = rgb(0.93, 0.39, 0.05)
  const ink = rgb(0.12, 0.14, 0.18)
  const muted = rgb(0.36, 0.4, 0.46)
  const border = rgb(0.78, 0.81, 0.87)
  const band = rgb(0.93, 0.95, 0.98)
  const zebra = rgb(0.97, 0.98, 0.99)

  const pages: PDFPage[] = []
  let page = pdf.addPage(PAGE)
  pages.push(page)
  let y = TOP

  const wrap = (text: string, f: PDFFont, size: number, maxWidth: number): string[] => {
    const lines: string[] = []
    for (const part of text.split('\n')) {
      let line = ''
      for (const word of part.split(/\s+/).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word
        if (f.widthOfTextAtSize(candidate, size) > maxWidth && line) {
          lines.push(line)
          line = word
        } else line = candidate
      }
      lines.push(line)
    }
    return lines
  }

  const header = () => {
    // Logo keeps its natural 512x165 aspect ratio.
    page.drawImage(logo, { x: LEFT, y: 776, width: 124, height: 40 })
    const right = (text: string, size: number, f: PDFFont, yy: number, color = muted) =>
      page.drawText(text, { x: RIGHT - f.widthOfTextAtSize(text, size), y: yy, size, font: f, color })
    right('HUMAN RESOURCES', 8.5, bold, 800, navy)
    right('REIMBURSEMENT FORM', 7.5, font, 788)
    right(`Ref: ${input.reference}`, 7.5, font, 776)
    page.drawLine({ start: { x: LEFT, y: 764 }, end: { x: RIGHT, y: 764 }, thickness: 2, color: orange })
  }
  header()

  const newPage = () => {
    page = pdf.addPage(PAGE)
    pages.push(page)
    y = TOP
    header()
  }
  const ensure = (height: number) => { if (y - height < BOTTOM) newPage() }

  /** Numbered section block: navy title band + bordered body. Returns body top y. */
  const section = (number: number | null, title: string, bodyHeight: number): number => {
    ensure(bodyHeight + 30 + 14)
    const top = y
    page.drawRectangle({ x: LEFT, y: top - 28, width: WIDTH, height: 28, color: band, borderColor: border, borderWidth: 0.8 })
    page.drawRectangle({ x: LEFT, y: top - 28 - bodyHeight, width: WIDTH, height: bodyHeight, borderColor: border, borderWidth: 0.8 })
    page.drawRectangle({ x: LEFT, y: top - 28 - bodyHeight, width: 4, height: 28 + bodyHeight, color: orange })
    if (number !== null) {
      page.drawCircle({ x: LEFT + 22, y: top - 14, size: 9, color: navy })
      const n = String(number)
      page.drawText(n, { x: LEFT + 22 - bold.widthOfTextAtSize(n, 9) / 2, y: top - 17.2, size: 9, font: bold, color: rgb(1, 1, 1) })
    }
    page.drawText(title.toUpperCase(), { x: LEFT + (number === null ? 16 : 40), y: top - 17.5, size: 10.5, font: bold, color: navy })
    y = top - 28 - bodyHeight - 14
    return top - 28 // body top edge
  }

  const text = (t: string, x: number, yy: number, size = 9.5, f: PDFFont = font, color = ink) =>
    page.drawText(t, { x, y: yy, size, font: f, color })

  const paragraph = (t: string, x: number, yy: number, width: number, size = 9.5): number => {
    const lines = wrap(t, font, size, width)
    lines.forEach((line, i) => text(line, x, yy - i * 13.5, size))
    return yy - lines.length * 13.5
  }

  const money = (v?: number) =>
    v === undefined ? '' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  // ---- Title ----
  text('REIMBURSEMENT FORM', LEFT, y, 19, bold, navy)
  y -= 20
  text(`Reference: ${input.reference}        Date of issue: ${formatLongDate(input.issueDate)}`, LEFT, y, 9, font, muted)
  y -= 14
  y = paragraph(
    'Complete this form to claim reimbursement of the eligible pre-employment and training costs listed in Section 2. ' +
    'Enter each amount in USD, tick the receipt column for every item supported by a receipt or proof of payment, ' +
    'attach the documents listed in Section 3, complete Sections 5 and 6, sign Section 5 and return the complete form to Human Resources.',
    LEFT, y, WIDTH,
  )
  y -= 12

  // ---- 1. Claimant details ----
  {
    const rows: [string, string][] = [
      ['Claimant name', input.claimantName],
      ...(input.jobTitle ? [['Position', input.jobTitle] as [string, string]] : []),
      ['Date of claim', ''],
      ['Phone / email', ''],
    ]
    const rowH = 24
    const bodyTop = section(1, 'Claimant details', rows.length * rowH + 8)
    rows.forEach(([label, value], i) => {
      const rowTop = bodyTop - 4 - i * rowH
      if (i > 0) page.drawLine({ start: { x: LEFT + 4, y: rowTop }, end: { x: RIGHT, y: rowTop }, thickness: 0.5, color: border })
      text(label.toUpperCase(), LEFT + 16, rowTop - 16, 7.5, bold, muted)
      if (value) text(value, LEFT + 170, rowTop - 16.5, 9.5)
      else page.drawLine({ start: { x: LEFT + 170, y: rowTop - 18 }, end: { x: RIGHT - 16, y: rowTop - 18 }, thickness: 0.7, color: muted })
    })
  }

  // ---- 2. Expenses table ----
  const items: Item[] = [
    { item: 'SSAFE certification', description: 'SSAFE certification cost', amount: input.ssafeUsd },
    { item: 'IFAK certification', description: 'IFAK certification cost', amount: input.ifakUsd },
    { item: 'Training logistics', description: 'Logistics for training and accommodation', amount: input.logisticsUsd },
    { item: 'Document translation', description: 'Translation of all documents into French and Portuguese', amount: input.translationUsd },
    { item: 'Human Rights certification', description: 'Human Rights certification cost', amount: input.humanRightsUsd },
  ]
  {
    // Column x-positions (absolute): No. | Item | Description | Amount | Currency | Receipt
    const cols = [LEFT, LEFT + 34, LEFT + 158, LEFT + 328, LEFT + 394, LEFT + 446, RIGHT]
    const headers = ['NO.', 'ITEM', 'DESCRIPTION', 'AMOUNT', 'CURRENCY', 'RECEIPT\nATTACHED']
    const descWidth = cols[3] - cols[2] - 14
    const itemWidth = cols[2] - cols[1] - 12
    const rowHeights = items.map(it =>
      Math.max(wrap(it.item, bold, 9, itemWidth).length, wrap(it.description, font, 9, descWidth).length) * 12 + 14)
    const headH = 30
    const totalH = 28
    const bodyTop = section(2, 'Expenses claimed', headH + rowHeights.reduce((a, b) => a + b, 0) + totalH)

    // Header row
    page.drawRectangle({ x: LEFT + 4, y: bodyTop - headH, width: WIDTH - 4, height: headH, color: navy })
    headers.forEach((h, c) => {
      const lines = h.split('\n')
      lines.forEach((line, i) => {
        const w = bold.widthOfTextAtSize(line, 7)
        const cx = c === 0 || c >= 4 ? (cols[c] + cols[c + 1]) / 2 - w / 2 : cols[c] + 8
        page.drawText(line, { x: cx, y: bodyTop - 13 - i * 10 - (lines.length === 1 ? 5 : 0), size: 7, font: bold, color: rgb(1, 1, 1) })
      })
    })
    // Column separators (header + body)
    const tableBottom = bodyTop - headH - rowHeights.reduce((a, b) => a + b, 0) - totalH
    for (let c = 1; c < cols.length - 1; c++)
      page.drawLine({ start: { x: cols[c], y: bodyTop }, end: { x: cols[c], y: tableBottom }, thickness: 0.5, color: border })

    let rowTop = bodyTop - headH
    items.forEach((it, i) => {
      const h = rowHeights[i]
      if (i % 2 === 1) page.drawRectangle({ x: LEFT + 4, y: rowTop - h, width: WIDTH - 4, height: h, color: zebra })
      page.drawLine({ start: { x: LEFT + 4, y: rowTop - h }, end: { x: RIGHT, y: rowTop - h }, thickness: 0.5, color: border })
      const base = rowTop - 17
      const num = String(i + 1)
      text(num, (cols[0] + cols[1]) / 2 - bold.widthOfTextAtSize(num, 9.5) / 2, base, 9.5, bold, navy)
      wrap(it.item, bold, 9, itemWidth).forEach((line, li) => text(line, cols[1] + 8, base - li * 12, 9, bold))
      wrap(it.description, font, 9, descWidth).forEach((line, li) => text(line, cols[2] + 8, base - li * 12, 9))
      if (it.amount !== undefined) {
        const amount = money(it.amount)
        text(amount, cols[4] - 10 - font.widthOfTextAtSize(amount, 9.5), base, 9.5)
      } else {
        page.drawLine({ start: { x: cols[3] + 10, y: base - 2 }, end: { x: cols[4] - 10, y: base - 2 }, thickness: 0.7, color: muted })
      }
      text('USD', (cols[4] + cols[5]) / 2 - font.widthOfTextAtSize('USD', 9) / 2, base, 9)
      // Receipt checkbox, centred in its column
      const box = 11
      page.drawRectangle({ x: (cols[5] + cols[6]) / 2 - box / 2, y: base - 2, width: box, height: box, borderColor: navy, borderWidth: 0.9 })
      rowTop -= h
    })

    // Total row
    page.drawRectangle({ x: LEFT + 4, y: rowTop - totalH, width: WIDTH - 4, height: totalH, color: band })
    text('TOTAL CLAIMED', cols[1] + 8, rowTop - 18, 9.5, bold, navy)
    const known = items.filter(it => it.amount !== undefined)
    if (known.length === items.length) {
      const total = money(items.reduce((sum, it) => sum + (it.amount ?? 0), 0))
      text(total, cols[4] - 10 - bold.widthOfTextAtSize(total, 10.5), rowTop - 18, 10.5, bold, navy)
    } else {
      page.drawLine({ start: { x: cols[3] + 10, y: rowTop - 20 }, end: { x: cols[4] - 10, y: rowTop - 20 }, thickness: 0.9, color: navy })
    }
    text('USD', (cols[4] + cols[5]) / 2 - bold.widthOfTextAtSize('USD', 9) / 2, rowTop - 18, 9, bold, navy)
  }


  // ---- Additional information (fills page 1, optional) ----
  {
    const bodyTop = section(null, 'Additional information (optional)', 118)
    text('Use this space for any explanation supporting the claim, or write N/A.', LEFT + 16, bodyTop - 18, 8.5, font, muted)
    for (let i = 0; i < 3; i++)
      page.drawLine({ start: { x: LEFT + 16, y: bodyTop - 48 - i * 28 }, end: { x: RIGHT - 16, y: bodyTop - 48 - i * 28 }, thickness: 0.7, color: muted })
  }

  // ---- 3. Supporting documents checklist ----
  {
    const docs: [string, string][] = [
      ['Receipts / proof of payment', 'One receipt or proof of payment for every amount claimed in Section 2.'],
      ['SSAFE certificate', 'Copy of the SSAFE certificate.'],
      ['IFAK certificate', 'Copy of the IFAK certificate.'],
      ['Human Rights certificate', 'Copy of the Human Rights certificate.'],
      ['Translated documents', 'French and Portuguese translations of all documents.'],
      ['Identification (ID)', 'Copy of national ID or passport.'],
      ['Bank details', 'Completed bank details in Section 6 (account name, bank, branch, account number, SWIFT/BIC, IBAN, currency).'],
    ]
    const descWidth = WIDTH - 210
    const rowHeights = docs.map(([, d]) => Math.max(1, wrap(d, font, 9, descWidth).length) * 12 + 12)
    const bodyTop = section(3, 'Supporting documents checklist', rowHeights.reduce((a, b) => a + b, 0) + 32)
    text('Tick each document attached. The claim cannot be processed until every applicable document is received.',
      LEFT + 16, bodyTop - 16, 8.5, font, muted)
    let rowTop = bodyTop - 24
    docs.forEach(([label, desc], i) => {
      const h = rowHeights[i]
      const base = rowTop - 13
      page.drawRectangle({ x: LEFT + 16, y: base - 2, width: 11, height: 11, borderColor: navy, borderWidth: 0.9 })
      wrap(label, bold, 9, 150).forEach((line, li) => text(line, LEFT + 38, base - li * 12, 9, bold))
      wrap(desc, font, 9, descWidth).forEach((line, li) => text(line, LEFT + 196, base - li * 12, 9))
      if (i < docs.length - 1)
        page.drawLine({ start: { x: LEFT + 16, y: rowTop - h + 4 }, end: { x: RIGHT - 16, y: rowTop - h + 4 }, thickness: 0.4, color: border })
      rowTop -= h
    })
  }

  // ---- 4. How to claim / payment ----
  {
    const steps = [
      'Enter each amount claimed in USD in Section 2, or confirm the amounts already shown, and add the total.',
      'Tick the receipt column and attach a receipt or proof of payment for every cost claimed.',
      'Attach every applicable document in the Section 3 checklist.',
      'Sign the claimant declaration in Section 5 in ink and complete your bank details in Section 6.',
      'Return the signed form with all attachments to Human Resources.',
    ]
    const lines = steps.map(s => wrap(s, font, 9.5, WIDTH - 72))
    const notesLines = input.notes ? wrap(input.notes, font, 9.5, WIDTH - 32) : []
    const paymentLines = wrap(
      'Approved amounts are reimbursed to the bank account in Section 6 after Human Resources has verified ' +
      'the signed form and supporting documents. Reimbursement takes 60 days from receipt of the complete signed ' +
      'form with all supporting documents. Costs without supporting proof may not be reimbursed.',
      font, 9.5, WIDTH - 32)
    const bodyH = lines.reduce((sum, l) => sum + l.length * 13.5 + 4, 0) +
      10 + paymentLines.length * 13.5 + (notesLines.length ? 22 + notesLines.length * 13.5 : 0) + 16
    const bodyTop = section(4, 'How to claim and payment', bodyH)
    let cursor = bodyTop - 20
    steps.forEach((_, i) => {
      text(`${i + 1}.`, LEFT + 16, cursor, 9.5, bold, orange)
      lines[i].forEach((line, li) => text(line, LEFT + 36, cursor - li * 13.5, 9.5))
      cursor -= lines[i].length * 13.5 + 4
    })
    cursor -= 4
    cursor = paragraph(
      'Approved amounts are reimbursed to the bank account in Section 6 after Human Resources has verified ' +
      'the signed form and supporting documents. Reimbursement takes 60 days from receipt of the complete signed form '
      + 'with all supporting documents. Costs without supporting proof may not be reimbursed.',
      LEFT + 16, cursor, WIDTH - 32,
    )
    if (input.notes) {
      cursor -= 6
      text('Notes', LEFT + 16, cursor, 9.5, bold, navy)
      paragraph(input.notes, LEFT + 16, cursor - 14, WIDTH - 32)
    }
  }

  // ---- 5. Claimant declaration & signatures ----
  {
    const declaration =
      `I, ${input.claimantName}, confirm that the costs claimed on this form were incurred by me for the purposes stated, ` +
      'that the amounts are correct, and that the receipts and documents ticked above are attached.'
    const declLines = wrap(declaration, font, 9.5, WIDTH - 32)
    const fields: [string, string][] = [
      ['Claimant name', input.claimantName],
      ['Claimant signature (ink)', ''],
      ['Signature date', ''],
    ]
    const bodyH = declLines.length * 13.5 + 14 + fields.length * 30 + 10
    const bodyTop = section(5, 'Claimant declaration', bodyH)
    let cursor = bodyTop - 20
    declLines.forEach((line, i) => text(line, LEFT + 16, cursor - i * 13.5, 9.5))
    cursor -= declLines.length * 13.5 + 14
    fields.forEach(([label, value]) => {
      text(label.toUpperCase(), LEFT + 16, cursor, 7.5, bold, muted)
      if (value) text(value, LEFT + 190, cursor, 9.5)
      else page.drawLine({ start: { x: LEFT + 190, y: cursor - 3 }, end: { x: RIGHT - 16, y: cursor - 3 }, thickness: 0.7, color: muted })
      cursor -= 30
    })
  }


  // ---- 6. Bank details ----
  {
    const fields: [string, string][] = [
      ['Account name', ''],
      ['Bank name', ''],
      ['Branch', ''],
      ['Account number', ''],
      ['SWIFT / BIC code', ''],
      ['IBAN (if applicable)', ''],
      ['Account currency', 'USD'],
    ]
    const bodyH = fields.length * 30 + 34
    const bodyTop = section(6, 'Bank details for payment', bodyH)
    text('Reimbursement will be paid to this account. Complete every field that applies; write N/A where a field does not apply.',
      LEFT + 16, bodyTop - 18, 8.5, font, muted)
    let cursor = bodyTop - 44
    fields.forEach(([label, value]) => {
      text(label.toUpperCase(), LEFT + 16, cursor, 7.5, bold, muted)
      if (value) text(value, LEFT + 190, cursor, 9.5)
      else page.drawLine({ start: { x: LEFT + 190, y: cursor - 3 }, end: { x: RIGHT - 16, y: cursor - 3 }, thickness: 0.7, color: muted })
      cursor -= 30
    })
  }

  // ---- 7. HR approval + stamp ----
  {
    const fields = ['Date form received', 'Documents checked by', 'Approved by (HR)', 'Approval date', 'Amount approved (USD)', 'Submitted to Finance (date)', 'Payment due date (60 days)', 'Payment reference']
    const bodyH = fields.length * 30 + 44
    const bodyTop = section(7, 'For Human Resources use', bodyH)
    let cursor = bodyTop - 22
    fields.forEach(label => {
      text(label.toUpperCase(), LEFT + 16, cursor, 7.5, bold, muted)
      page.drawLine({ start: { x: LEFT + 190, y: cursor - 3 }, end: { x: LEFT + 330, y: cursor - 3 }, thickness: 0.7, color: muted })
      cursor -= 30
    })
    text('Issued by: Reintje van Haeringen — Human Resources — CARE International', LEFT + 16, cursor - 2, 8.5, font, muted)
    // Stamp keeps its natural 1536x1024 aspect ratio, clear of all text.
    page.drawImage(stamp, { x: RIGHT - 126, y: bodyTop - bodyH + 8, width: 112, height: 75, opacity: 0.85 })
  }

  // ---- Footers ----
  pages.forEach((target, index) => {
    target.drawLine({ start: { x: LEFT, y: 48 }, end: { x: RIGHT, y: 48 }, thickness: 0.7, color: border })
    target.drawText(`CARE International  |  ${input.reference}  |  Reimbursement form`,
      { x: LEFT, y: 34, size: 7, font, color: muted })
    const label = `Page ${index + 1} of ${pages.length}`
    target.drawText(label, { x: RIGHT - font.widthOfTextAtSize(label, 7), y: 34, size: 7, font, color: muted })
  })

  return pdf.save()
}
