-- Admin contract issuance.
-- Adds contract_* columns mirroring the existing offer_* columns on
-- assessment_submissions. Apply before issuing contracts from the admin;
-- contract draft preview works without this migration.

alter table public.assessment_submissions
  add column if not exists contract_status text,
  add column if not exists contract_error text,
  add column if not exists contract_request_key text,
  add column if not exists contract_reference text,
  add column if not exists contract_employee_name text,
  add column if not exists contract_job_title text,
  add column if not exists contract_department text,
  add column if not exists contract_line_manager text,
  add column if not exists contract_work_arrangement text,
  add column if not exists contract_duty_station text,
  add column if not exists contract_type text,
  add column if not exists contract_start_date date,
  add column if not exists contract_end_date date,
  add column if not exists contract_probation_period text,
  add column if not exists contract_basic_salary numeric,
  add column if not exists contract_allowances text,
  add column if not exists contract_working_hours text,
  add column if not exists contract_annual_leave text,
  add column if not exists contract_notice_period text,
  add column if not exists contract_governing_law text,
  add column if not exists contract_signing_deadline date,
  add column if not exists contract_sent_at timestamptz,
  add column if not exists contract_issued_by text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'assessment_submissions_contract_status_check'
  ) then
    alter table public.assessment_submissions
      add constraint assessment_submissions_contract_status_check
      check (contract_status is null or contract_status in ('generating', 'sent', 'failed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'assessment_submissions_contract_dates_check'
  ) then
    alter table public.assessment_submissions
      add constraint assessment_submissions_contract_dates_check
      check (contract_start_date is null or contract_end_date is null or contract_end_date > contract_start_date);
  end if;
end $$;

create index if not exists assessment_submissions_contract_status_idx
  on public.assessment_submissions (contract_status)
  where contract_status is not null;
