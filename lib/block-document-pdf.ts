import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import fs from 'node:fs/promises'
import path from 'node:path'

/**
 * Shared professional "block format" renderer for issued documents.
 *
 * Every issued document (offer letter, employment contract, ...) is laid out
 * the same way: branded header, title block, a wrapped summary table, then
 * numbered clause blocks with a header band, followed by signature blocks
 * and a page-numbered footer. Content is supplied as data so the layout —
 * margins, wrapping, page breaks — is identical across documents.
 */

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'sub'; heading: string; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'steps'; items: string[] }
  | { kind: 'highlight'; label: string; text: string }

export type Clause = { title: string; blocks: Block[] }

export type BlockDocumentInput = {
  /** Small caps label in the header, e.g. "EMPLOYMENT CONTRACT". */
  documentLabel: string
  title: string
  reference: string
  /** Pre-formatted issue date shown beside the reference. */
  dateLabel: string
  /** Summary table rows. Values wrap; they are never truncated. */
  summary: [string, string][]
  intro: string[]
  clauses: Clause[]
  signOff: string[]
  /** Name rendered as the issuer signature. */
  signatoryName: string
  signatoryTitle: string
  /** Final signature page for the recipient. */
  acceptance: {
    heading: string
    paragraphs: string[]
    fields: { label: string; value?: string }[]
    returnInstructions: string
  }
  footerLabel: string
}

const PAGE: [number, number] = [595.28, 841.89] // A4
const LEFT = 48
const WIDTH = 502
const TOP = 742
const BOTTOM = 56
const BODY = 9.5
const GAP = 13.5
const HEADER_H = 28

export async function buildBlockDocumentPdf(input: BlockDocumentInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const signatureFont = await pdf.embedFont(StandardFonts.TimesRomanItalic)
  const logo = await pdf.embedPng(await fs.readFile(path.join(process.cwd(), 'public/care-logo.png')))
  const watermark = await pdf.embedPng(await fs.readFile(path.join(process.cwd(), 'public/care-seal.png')))
  const stamp = await pdf.embedPng(await fs.readFile(path.join(process.cwd(), 'public/care-stamp.png')))

  const navy = rgb(0.04, 0.16, 0.34)
  const orange = rgb(0.93, 0.39, 0.05)
  const ink = rgb(0.12, 0.14, 0.18)
  const muted = rgb(0.36, 0.4, 0.46)
  const border = rgb(0.82, 0.85, 0.9)

  const pages: PDFPage[] = []
  let page = pdf.addPage(PAGE)
  pages.push(page)
  let y = TOP

  const header = () => {
    page.drawImage(logo, { x: 45, y: 774, width: 128, height: 42 })
    page.drawText('HUMAN RESOURCES', { x: 426, y: 794, size: 8, font: bold, color: navy })
    const labelWidth = font.widthOfTextAtSize(input.documentLabel, 7)
    page.drawText(input.documentLabel, { x: 550 - labelWidth, y: 781, size: 7, font, color: muted })
    page.drawLine({ start: { x: 45, y: 766 }, end: { x: 550, y: 766 }, thickness: 2, color: orange })
    page.drawImage(watermark, { x: 128, y: 330, width: 340, height: 110, opacity: 0.06 })
  }
  header()

  const newPage = () => {
    page = pdf.addPage(PAGE)
    pages.push(page)
    y = TOP
    header()
  }

  const wrap = (text: string, textFont: PDFFont, textSize: number, maxWidth: number): string[] => {
    const lines: string[] = []
    for (const part of text.split('\n')) {
      let line = ''
      for (const word of part.split(/\s+/).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word
        if (textFont.widthOfTextAtSize(candidate, textSize) > maxWidth && line) {
          lines.push(line)
          line = word
        } else line = candidate
      }
      lines.push(line)
    }
    return lines
  }

  const inner = WIDTH - 38
  const measure = (block: Block): number => {
    switch (block.kind) {
      case 'p': return wrap(block.text, font, BODY, inner).length * GAP + 6
      case 'sub': return 13 + wrap(block.text, font, BODY, inner).length * GAP + 6
      case 'bullets':
      case 'steps': return block.items.reduce((sum, item) => sum + wrap(item, font, BODY, inner - 16).length * GAP + 3, 0) + 4
      case 'highlight': return wrap(block.text, bold, 10, inner - 20).length * 14 + 34
    }
  }

  const draw = (block: Block, cursor: number, textX: number): number => {
    switch (block.kind) {
      case 'p': {
        const lines = wrap(block.text, font, BODY, inner)
        lines.forEach((line, i) => page.drawText(line, { x: textX, y: cursor - i * GAP, size: BODY, font, color: ink }))
        return cursor - (lines.length * GAP + 6)
      }
      case 'sub': {
        page.drawText(block.heading, { x: textX, y: cursor, size: BODY, font: bold, color: navy })
        const lines = wrap(block.text, font, BODY, inner)
        lines.forEach((line, i) => page.drawText(line, { x: textX, y: cursor - 13 - i * GAP, size: BODY, font, color: ink }))
        return cursor - 13 - (lines.length * GAP + 6)
      }
      case 'bullets':
      case 'steps': {
        block.items.forEach((item, itemIndex) => {
          const lines = wrap(item, font, BODY, inner - 16)
          if (block.kind === 'bullets') page.drawCircle({ x: textX + 4, y: cursor + 3, size: 1.7, color: orange })
          else page.drawText(`${itemIndex + 1}.`, { x: textX, y: cursor, size: BODY, font: bold, color: orange })
          lines.forEach((line, i) => page.drawText(line, { x: textX + 16, y: cursor - i * GAP, size: BODY, font, color: ink }))
          cursor -= lines.length * GAP + 3
        })
        return cursor - 4
      }
      case 'highlight': {
        const lines = wrap(block.text, bold, 10, inner - 20)
        const boxHeight = lines.length * 14 + 20
        cursor -= 6
        page.drawRectangle({ x: textX, y: cursor - boxHeight + 12, width: inner, height: boxHeight, color: rgb(1, 0.96, 0.92), borderColor: rgb(0.95, 0.75, 0.55), borderWidth: 0.6 })
        page.drawText(block.label.toUpperCase(), { x: textX + 10, y: cursor - 2, size: 7, font: bold, color: orange })
        lines.forEach((line, i) => page.drawText(line, { x: textX + 10, y: cursor - 16 - i * 14, size: 10, font: bold, color: navy }))
        return cursor - boxHeight - 2
      }
    }
  }

  /** One numbered clause block; splits across pages with a "(continued)" band. */
  const clauseBlock = (clause: Clause, number: number | null) => {
    const remaining = [...clause.blocks]
    let continued = false
    while (remaining.length) {
      const available = y + 10 - BOTTOM
      const base = HEADER_H + 12 + 8
      if (base + measure(remaining[0]) > available && y < TOP) { newPage(); continue }
      const chosen: Block[] = []
      let used = base
      while (remaining.length) {
        const height = measure(remaining[0])
        if (used + height > available && chosen.length > 0) break
        chosen.push(remaining.shift() as Block)
        used += height
      }
      const top = y + 10
      const bottom = top - used
      page.drawRectangle({ x: LEFT, y: bottom, width: WIDTH, height: used, borderColor: border, borderWidth: 0.8 })
      page.drawRectangle({ x: LEFT, y: top - HEADER_H, width: WIDTH, height: HEADER_H, color: rgb(0.93, 0.95, 0.98), opacity: 0.85 })
      page.drawRectangle({ x: LEFT, y: bottom, width: 4, height: used, color: orange })
      if (number !== null) {
        page.drawCircle({ x: LEFT + 24, y: top - HEADER_H / 2, size: 9, color: navy })
        const label = String(number)
        page.drawText(label, { x: LEFT + 24 - bold.widthOfTextAtSize(label, 9) / 2, y: top - HEADER_H / 2 - 3.2, size: 9, font: bold, color: rgb(1, 1, 1) })
      }
      page.drawText(`${clause.title.toUpperCase()}${continued ? ' (CONTINUED)' : ''}`, { x: LEFT + (number === null ? 20 : 40), y: top - HEADER_H / 2 - 3.6, size: 10.5, font: bold, color: navy })
      let cursor = top - HEADER_H - 16
      chosen.forEach(block => { cursor = draw(block, cursor, LEFT + 20) })
      y = bottom - 14
      continued = true
    }
  }

  /** Unnumbered block (intro, sign-off, acceptance) in the same frame. */
  const plainBlock = (title: string, blocks: Block[]) => {
    clauseBlock({ title, blocks }, null)
  }

  const summaryTable = (rows: [string, string][]) => {
    const keyWidth = 178
    const valueX = LEFT + 205
    const valueWidth = LEFT + WIDTH - valueX - 12
    const heights = rows.map(([key, value]) => Math.max(24,
      wrap(key.toUpperCase(), bold, 7.5, keyWidth).length * 10 + 12,
      wrap(value, font, 9.5, valueWidth).length * 12.5 + 10))
    const total = heights.reduce((a, b) => a + b, 0)
    if (y - total < 75) newPage()
    const top = y + 14
    page.drawRectangle({ x: LEFT, y: top - total, width: WIDTH, height: total, color: rgb(0.97, 0.97, 0.98), borderColor: rgb(0.85, 0.87, 0.9), borderWidth: 0.8 })
    page.drawRectangle({ x: LEFT, y: top - total, width: 4, height: total, color: orange })
    let rowTop = top
    rows.forEach(([key, value], index) => {
      const height = heights[index]
      if (index > 0) page.drawLine({ start: { x: LEFT, y: rowTop }, end: { x: LEFT + WIDTH, y: rowTop }, thickness: 0.5, color: rgb(0.85, 0.87, 0.9) })
      wrap(key.toUpperCase(), bold, 7.5, keyWidth).forEach((line, i) =>
        page.drawText(line, { x: LEFT + 12, y: rowTop - 15 - i * 10, size: 7.5, font: bold, color: muted }))
      const emphasise = /salary/i.test(key)
      wrap(value, emphasise ? bold : font, 9.5, valueWidth).forEach((line, i) =>
        page.drawText(line, { x: valueX, y: rowTop - 15 - i * 12.5, size: 9.5, font: emphasise ? bold : font, color: emphasise ? navy : ink }))
      rowTop -= height
    })
    y = top - total - 18
  }

  // Title block
  page.drawText(input.title, { x: 55, y, size: 18, font: bold, color: navy })
  y -= 22
  page.drawText(`Reference: ${input.reference}      Date: ${input.dateLabel}`, { x: 55, y, size: 9, font, color: muted })
  y -= 28

  summaryTable(input.summary)
  if (input.intro.length) plainBlock('Introduction', input.intro.map(text => ({ kind: 'p', text })))
  input.clauses.forEach((clause, index) => clauseBlock(clause, index + 1))

  if (y - 170 < BOTTOM) newPage()
  plainBlock('Issued by', [
    ...input.signOff.map(text => ({ kind: 'p', text }) as Block),
    { kind: 'sub', heading: input.signatoryName, text: input.signatoryTitle },
  ])
  // Issuer signature sits directly under its block.
  y -= 6
  page.drawText(input.signatoryName, { x: 55, y, size: 20, font: signatureFont, color: navy })
  y -= 10
  page.drawLine({ start: { x: 55, y }, end: { x: 235, y }, thickness: 0.8, color: navy })
  y -= 16

  // Recipient signature page
  newPage()
  page.drawText(input.acceptance.heading, { x: 55, y, size: 15, font: bold, color: navy })
  y -= 30
  plainBlock('Acknowledgement', input.acceptance.paragraphs.map(text => ({ kind: 'p', text })))
  y -= 6
  for (const field of input.acceptance.fields) {
    if (y - 40 < BOTTOM) newPage()
    page.drawText(field.label.toUpperCase(), { x: 55, y, size: 8, font: bold, color: muted })
    if (field.value) page.drawText(field.value, { x: 220, y, size: 9.5, font, color: ink })
    else page.drawLine({ start: { x: 220, y: y - 3 }, end: { x: 430, y: y - 3 }, thickness: 0.8, color: ink })
    y -= 34
  }
  y -= 6
  plainBlock('Return instructions', [{ kind: 'p', text: input.acceptance.returnInstructions }])
  if (y - 92 < BOTTOM) newPage()
  page.drawImage(stamp, { x: LEFT + WIDTH - 126, y: y - 84, width: 112, height: 75, opacity: 0.85 })

  pages.forEach((target, index) => {
    target.drawLine({ start: { x: 45, y: 45 }, end: { x: 550, y: 45 }, thickness: 0.7, color: rgb(0.8, 0.82, 0.85) })
    target.drawText(input.footerLabel, { x: 45, y: 30, size: 7, font, color: muted })
    target.drawText(`Page ${index + 1} of ${pages.length}`, { x: 487, y: 30, size: 7, font, color: muted })
  })

  return pdf.save()
}
