'use client'
import { useState } from 'react'
import { Download, LoaderCircle, ReceiptText } from 'lucide-react'
export default function ReimbursementForm({candidateId,claimantName,jobTitle}:{candidateId:string;claimantName:string;jobTitle:string}) {
  const [form,setForm]=useState({claimantName,jobTitle,ssafeUsd:'',ifakUsd:'',logisticsUsd:'',translationUsd:'',humanRightsUsd:'',notes:''})
  const [busy,setBusy]=useState(false); const [status,setStatus]=useState('')
  async function generate(){
    setBusy(true);setStatus('')
    try{
      const num=(v:string)=>v===''?undefined:Number(v)
      const r=await fetch('/api/admin/candidates/reimbursement',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submissionId:candidateId,claimantName:form.claimantName,jobTitle:form.jobTitle,ssafeUsd:num(form.ssafeUsd),ifakUsd:num(form.ifakUsd),logisticsUsd:num(form.logisticsUsd),translationUsd:num(form.translationUsd),humanRightsUsd:num(form.humanRightsUsd),notes:form.notes})})
      if(!r.ok){const d=await r.json();throw new Error(d.error||'Form could not be generated.')}
      const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download=`reimbursement-form-${form.claimantName.replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.pdf`;a.click();URL.revokeObjectURL(url)
      setStatus('Reimbursement form downloaded.')
    }catch(e){setStatus(e instanceof Error?e.message:'Form could not be generated.')}finally{setBusy(false)}
  }
  const cls='h-10 rounded-xl border border-border bg-background px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'
  const field=(key:keyof typeof form,label:string,type='text')=>(
    <label className="grid gap-1.5 text-sm font-semibold"><span>{label}</span>
    <input type={type} min={type==='number'?'0':undefined} step="any" value={form[key]} onChange={e=>setForm(p=>({...p,[key]:e.target.value}))} className={cls}/></label>)
  return <section className="mt-6 rounded-3xl border border-primary/20 bg-primary/5 p-5">
    <div className="flex items-start gap-3"><div className="rounded-xl bg-primary/10 p-2 text-primary"><ReceiptText className="size-5"/></div>
    <div><h2 className="font-semibold">Generate reimbursement form</h2>
    <p className="mt-1 text-sm leading-6 text-muted-foreground">Letterhead form with footer and stamp covering SSAFE (USD), IFAK, training logistics and accommodation, French/Portuguese translation of all documents, and Human Rights certification. Leave an amount blank for the claimant to complete.</p></div></div>
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      {field('claimantName','Claimant full name')}{field('jobTitle','Job title')}
      {field('ssafeUsd','SSAFE certification cost (USD)','number')}
      {field('ifakUsd','IFAK certification cost (USD)','number')}
      {field('logisticsUsd','Logistics for training and accommodation (USD)','number')}
      {field('translationUsd','Translation FR/PT, all documents (USD)','number')}
      {field('humanRightsUsd','Human Rights certification cost (USD)','number')}
      {field('notes','Notes (optional)')}
    </div>
    <button type="button" onClick={generate} disabled={busy} className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
      {busy?<LoaderCircle className="size-4 animate-spin"/>:<Download className="size-4"/>}{busy?'Generating…':'Generate reimbursement PDF'}</button>
    {status&&<p role="status" className="mt-4 rounded-xl bg-background px-3 py-2 text-sm text-muted-foreground">{status}</p>}
  </section>
}
