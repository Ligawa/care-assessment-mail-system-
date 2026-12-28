import { buildBlockDocumentPdf } from './block-document-pdf'
import { formatLongDate } from './offer-letter-pdf'
import type { ReimbursementInput } from './reimbursement-schema'

const usd = (v?: number) => v === undefined ? 'USD __________' : `USD ${v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`

export async function buildReimbursementPdf(input: Omit<ReimbursementInput,'submissionId'> & { reference:string; issueDate:Date }) {
  const rows: [string,string][] = [
    ['Claimant', input.claimantName],
    ...(input.jobTitle ? [['Position', input.jobTitle] as [string,string]] : []),
    ['SSAFE certification cost', usd(input.ssafeUsd)],
    ['IFAK certification cost', usd(input.ifakUsd)],
    ['Logistics for training and accommodation', usd(input.logisticsUsd)],
    ['Translation of all documents (French and Portuguese)', usd(input.translationUsd)],
    ['Human Rights certification cost', usd(input.humanRightsUsd)],
  ]
  const total = [input.ssafeUsd,input.ifakUsd,input.logisticsUsd,input.translationUsd,input.humanRightsUsd]
  if (total.every(v=>v!==undefined)) rows.push(['Total claimed', usd(total.reduce((a,b)=>a+(b??0),0))])
  return buildBlockDocumentPdf({
    documentLabel:'REIMBURSEMENT FORM', title:'REIMBURSEMENT FORM', reference:input.reference,
    dateLabel:formatLongDate(input.issueDate), summary:rows,
    intro:[`Dear ${input.claimantName},`,'Complete this form to claim reimbursement of the eligible pre-employment and training costs listed below. Attach receipts or proof of payment for every amount claimed. Amounts left blank are to be completed by the claimant.'],
    clauses:[
      {title:'Eligible costs',blocks:[{kind:'bullets',items:[
        'SSAFE certification cost (USD).','IFAK certification cost.',
        'Logistics for training and accommodation costs.',
        'Translation of all documents into French and Portuguese.',
        'Human Rights certification cost — certificate obtainable from info@meridianlanguagegroup.org or http://meridianlanguagegroup.org/.',
      ]}]},
      {title:'How to claim',blocks:[{kind:'steps',items:[
        'Enter each amount claimed in USD in the summary table, or confirm the amounts shown.',
        'Attach a receipt or proof of payment for every cost claimed.',
        'Sign the claimant declaration page in ink.',
        'Return the signed form with all receipts to Human Resources.',
      ]}, ...(input.notes?[{kind:'sub' as const,heading:'Notes',text:input.notes}]:[])]},
      {title:'Payment',blocks:[{kind:'p',text:'Approved amounts are reimbursed through the payment arrangement confirmed by Human Resources after the signed form and supporting receipts have been verified. Costs without supporting proof may not be reimbursed.'}]},
    ],
    signOff:['Yours sincerely,'], signatoryName:'Reintje van Haeringen',
    signatoryTitle:'Reintje van Haeringen - Human Resources - CARE International',
    acceptance:{heading:'CLAIMANT DECLARATION',paragraphs:[
      `I, ${input.claimantName}, confirm that the costs claimed on this form were incurred by me for the purposes stated, that the amounts are correct, and that receipts or proof of payment are attached for every amount claimed.`,
    ],fields:[
      {label:'Claimant name',value:input.claimantName},{label:'Claimant signature (ink)'},
      {label:'Signature date'},{label:'Bank / payment details'},
      {label:'Approved by (HR)'},{label:'Approval date'},
    ],returnInstructions:'Sign this page in ink and return the complete form with all receipts to Human Resources.'},
    footerLabel:`CARE International  |  ${input.reference}  |  Reimbursement form`,
  })
}
