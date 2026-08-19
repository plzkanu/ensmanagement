/**
 * AppData → ensmgmt_* 도메인 테이블 동기화 (전체 교체)
 */

function asText(v) {
  if (v == null) return null;
  return String(v);
}

function asBool(v) {
  return v === true || v === "true" || v === "Y" || v === 1;
}

async function fetchAll(supabase, table, columns) {
  const pageSize = 1000;
  let from = 0;
  const rows = [];
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`${table} select 실패: ${error.message}`);
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

/** PK 목록으로 배치 삭제 후 insert */
async function replaceRows(supabase, table, rows, pkColumns) {
  const existing = await fetchAll(supabase, table, pkColumns.join(","));
  if (existing.length) {
    const chunk = 200;
    for (let i = 0; i < existing.length; i += chunk) {
      const part = existing.slice(i, i + chunk);
      let q = supabase.from(table).delete();
      if (pkColumns.length === 1) {
        const col = pkColumns[0];
        q = q.in(
          col,
          part.map((r) => r[col]),
        );
      } else {
        // composite: 한 행씩 삭제 (매트릭스 규모는 수백~수천)
        for (const row of part) {
          let dq = supabase.from(table).delete();
          for (const col of pkColumns) dq = dq.eq(col, row[col]);
          const { error } = await dq;
          if (error) throw new Error(`${table} delete 실패: ${error.message}`);
        }
        continue;
      }
      const { error } = await q;
      if (error) throw new Error(`${table} delete 실패: ${error.message}`);
    }
  }

  if (!rows.length) {
    console.log(`  ${table}: 0`);
    return;
  }

  const chunk = 200;
  for (let i = 0; i < rows.length; i += chunk) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + chunk));
    if (error) throw new Error(`${table} insert 실패: ${error.message}`);
  }
  console.log(`  ${table}: ${rows.length}`);
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} appData
 */
export async function syncDomainTables(supabase, appData) {
  const now = new Date().toISOString();
  console.log("도메인 테이블 이관:");

  const workers = [];
  const educations = [];
  for (const w of appData.roster || []) {
    const empNo = asText(w.empNo) || "";
    if (!empNo) continue;
    workers.push({
      emp_no: empNo,
      name: asText(w.name) || "",
      dept: asText(w.dept) || "",
      org: asText(w.org) || "",
      position: asText(w.position) || "",
      office: asText(w.office) || "",
      active: asText(w.active) ?? "",
      employee_class: asText(w.employeeClass) || "",
      birth_date: asText(w.birthDate),
      age: asText(w.age),
      hire_date: asText(w.hireDate),
      pq: asBool(w.pq),
      assignment_grade: asText(w.assignmentGrade),
      assignment_source: asText(w.assignmentSource),
      assignment_updated_at: asText(w.assignmentUpdatedAt),
      exit_pending: asBool(w._exitPending),
      payload: w,
      updated_at: now,
    });
    for (const edu of w.educations || []) {
      const id = asText(edu.id) || `EDU-${empNo}-${educations.length}`;
      educations.push({
        id,
        emp_no: empNo,
        degree: asText(edu.degree),
        school: asText(edu.school),
        major: asText(edu.major),
        representative: asBool(edu.representative),
        source: asText(edu.source),
        payload: edu,
      });
    }
  }
  await replaceRows(supabase, "ensmgmt_workers", workers, ["emp_no"]);
  await replaceRows(supabase, "ensmgmt_worker_educations", educations, ["id"]);

  const quals = (appData.qualifications || []).map((q, i) => {
    const recordId =
      asText(q._recordId) ||
      asText(q._baseId) ||
      `Q-${q.sn || ""}-${q.it || ""}-${i}`;
    return {
      record_id: recordId,
      name: asText(q.n) || "",
      emp_no: asText(q.sn),
      office: asText(q.o) || "",
      item_type: asText(q.it) || "",
      acquired: asText(q.acq),
      expiry: asText(q.e),
      cert_no: asText(q.cno),
      issue_date: asText(q.issueDate),
      issue_category: asText(q.issueCategory),
      issuer: asText(q.issuer),
      request_type: asText(q.requestType),
      history_status: asText(q.historyStatus),
      base_id: asText(q._baseId),
      roster_linked: q.rosterLinked == null ? null : asBool(q.rosterLinked),
      source_sheet: asText(q.sourceSheet),
      source_note: asText(q.sourceNote),
      note: asText(q.note),
      docs: Array.isArray(q.docs) ? q.docs : [],
      payload: q,
      updated_at: now,
    };
  });
  await replaceRows(supabase, "ensmgmt_qualifications", quals, ["record_id"]);

  const qreqs = (appData.qualRequests || []).map((r) => ({
    id: Number(r.id),
    no: asText(r.no),
    office: asText(r.o),
    emp_no: asText(r.sn),
    name: asText(r.n),
    item: asText(r.item),
    lv: r.lv == null ? null : Number(r.lv),
    type: asText(r.type),
    date: asText(r.date),
    status: asText(r.status),
    files: Array.isArray(r.files) ? r.files : [],
    memo: asText(r.memo),
    applicant_office: asText(r.applicantOffice),
    applicant_name: asText(r.applicantName),
    acq: asText(r.acq),
    exp: asText(r.exp),
    cno: asText(r.cno),
    issue_date: asText(r.issueDate),
    issued_at: asText(r.issuedAt),
    issue_category: asText(r.issueCategory),
    issuer: asText(r.issuer),
    reject_reason: asText(r.rejectReason),
    reject_date: asText(r.rejectDate),
    review: r.review || null,
    payload: r,
    updated_at: now,
  }));
  await replaceRows(supabase, "ensmgmt_qual_requests", qreqs, ["id"]);

  const projects = (appData.projects || []).map((p) => ({
    id: Number(p.id),
    name: asText(p.n) || "",
    office: asText(p.o) || "",
    start_date: asText(p.s),
    end_date: asText(p.e),
    region: asText(p.region),
    plant: asText(p.plant),
    site: asText(p.site),
    unit: asText(p.unit),
    need: p.need ?? null,
    secured: p.secured ?? null,
    status: asText(p.st),
    payload: p,
    updated_at: now,
  }));
  await replaceRows(supabase, "ensmgmt_projects", projects, ["id"]);

  const works = [];
  const assignments = [];
  for (const w of appData.works || []) {
    works.push({
      id: Number(w.id),
      oh_id: w.ohId == null ? null : Number(w.ohId),
      name: asText(w.n) || "",
      applicant: asText(w.applicant),
      start_date: asText(w.s),
      end_date: asText(w.e),
      need: w.need ?? null,
      secured: w.secured ?? null,
      manager_comment: asText(w.managerComment),
      status: asText(w.status),
      region: asText(w.region),
      site: asText(w.site),
      unit: asText(w.unit),
      office: asText(w.o),
      st: asText(w.st),
      payload: w,
      updated_at: now,
    });
    for (const a of w.assignments || []) {
      assignments.push({
        work_id: Number(w.id),
        request_id: a.requestId == null ? null : Number(a.requestId),
        person: asText(a.person),
        emp_no: asText(a.empNo),
        office: asText(a.office),
        status: asText(a.status),
        start_date: asText(a.start),
        end_date: asText(a.end),
        reason: asText(a.reason),
        cancelled_at: asText(a.cancelledAt),
        payload: a,
      });
    }
  }
  await replaceRows(supabase, "ensmgmt_works", works, ["id"]);
  await replaceRows(supabase, "ensmgmt_work_assignments", assignments, ["id"]);

  const approvals = (appData.requests || []).map((r) => ({
    id: Number(r.id),
    to_office: asText(r.to),
    from_office: asText(r.from),
    proj: asText(r.proj),
    cond: asText(r.cond),
    period: asText(r.period),
    status: asText(r.status),
    work_id: r.workId == null ? null : Number(r.workId),
    person: asText(r.person),
    emp_no: asText(r.empNo),
    start_date: asText(r.start),
    end_date: asText(r.end),
    requested_at: asText(r.requestedAt),
    payload: r,
    updated_at: now,
  }));
  await replaceRows(supabase, "ensmgmt_approvals", approvals, ["id"]);

  const cells = [];
  const members = [];
  for (const [office, grades] of Object.entries(appData.dashboardData || {})) {
    for (const [grade, raw] of Object.entries(grades || {})) {
      const cell = raw && typeof raw === "object" ? raw : {};
      cells.push({
        office,
        grade,
        design: cell.d == null || cell.d === "" ? null : Number(cell.d),
      });
      for (const p of Array.isArray(cell.names) ? cell.names : []) {
        members.push({
          office,
          grade,
          emp_no: asText(p.empNo) || "",
          name: asText(p.n) || "",
          pq: asBool(p.pq),
        });
      }
    }
  }
  await replaceRows(supabase, "ensmgmt_matrix_cells", cells, ["office", "grade"]);
  await replaceRows(supabase, "ensmgmt_matrix_members", members, [
    "office",
    "grade",
    "emp_no",
    "name",
  ]);

  const hist = (appData.employmentHistory || []).map((h) => ({
    key: asText(h.key) || `${h.empNo}-${h.office}`,
    person: asText(h.person),
    emp_no: asText(h.empNo),
    office: asText(h.office),
    reactor: asText(h.reactor),
    start_date: asText(h.start),
    end_date: asText(h.end),
    source: asText(h.source),
    payload: h,
  }));
  await replaceRows(supabase, "ensmgmt_employment_history", hist, ["key"]);

  const notes = Object.entries(appData.empNotes || {}).map(([emp_no, note]) => ({
    emp_no,
    note: asText(note) || "",
    updated_at: now,
  }));
  await replaceRows(supabase, "ensmgmt_emp_notes", notes, ["emp_no"]);

  const nas = Object.entries(appData.empNA || {}).map(([emp_no, flag]) => ({
    emp_no,
    flag: asBool(flag),
    updated_at: now,
  }));
  await replaceRows(supabase, "ensmgmt_emp_na", nas, ["emp_no"]);

  const langs = Object.entries(appData.languages || {}).map(([emp_no, v]) => ({
    emp_no,
    type: asText(v?.type),
    value: asText(v?.value),
    payload: v || {},
  }));
  await replaceRows(supabase, "ensmgmt_languages", langs, ["emp_no"]);

  const dispatch = Object.entries(appData.dispatch || {}).map(([map_key, v]) => ({
    map_key,
    emp_no: asText(v?.empNo),
    project: asText(v?.p),
    start_date: asText(v?.s),
    end_date: asText(v?.e),
    work_id: v?.workId == null ? null : Number(v.workId),
    payload: v,
  }));
  await replaceRows(supabase, "ensmgmt_dispatch", dispatch, ["map_key"]);

  const dh = (appData.dispatchHistory || []).map((row) => ({
    emp_no: asText(row?.empNo),
    payload: row,
  }));
  await replaceRows(supabase, "ensmgmt_dispatch_history", dh, ["id"]);

  const transfers = (appData.transfers || []).map((t) => ({
    name: asText(t.name),
    emp_no: asText(t.empNo),
    old_office: asText(t.oldOffice),
    new_office: asText(t.newOffice),
    grade: asText(t.grade),
    done: asBool(t.done),
    processed_at: asText(t.processedAt),
    payload: t,
  }));
  await replaceRows(supabase, "ensmgmt_transfers", transfers, ["id"]);

  const exits = (appData.exits || []).map((e) => ({
    name: asText(e.name),
    emp_no: asText(e.empNo),
    office: asText(e.office),
    dept: asText(e.dept),
    position: asText(e.position),
    assignment_grade: asText(e.assignmentGrade),
    pq: e.pq == null ? null : asBool(e.pq),
    status: asText(e.status),
    detected_at: asText(e.detectedAt),
    processed_at: asText(e.processedAt),
    previously_rejected_at: asText(e.previouslyRejectedAt),
    payload: e,
  }));
  await replaceRows(supabase, "ensmgmt_exits", exits, ["id"]);

  const retired = (appData.retired || [])
    .map((r) => ({
      emp_no: asText(r.empNo) || "",
      name: asText(r.name),
      office: asText(r.office),
      employment_status: asText(r.employmentStatus),
      retired_at: asText(r.retiredAt),
      retired_date: asText(r.retiredDate),
      payload: r,
    }))
    .filter((r) => r.emp_no);
  await replaceRows(supabase, "ensmgmt_retired", retired, ["emp_no"]);

  const logs = (appData.log || []).map((row) => ({
    t: asText(row.t),
    m: asText(row.m),
    payload: row,
  }));
  await replaceRows(supabase, "ensmgmt_activity_log", logs, ["id"]);

  const metaRows = [];
  if (appData.meta && typeof appData.meta === "object") {
    for (const [key, value] of Object.entries(appData.meta)) {
      metaRows.push({ key, value: value ?? null, updated_at: now });
    }
  }
  await replaceRows(supabase, "ensmgmt_app_meta", metaRows, ["key"]);
}

/** 도메인 테이블 존재 여부 */
export async function probeDomainTables(supabase) {
  const { error } = await supabase
    .from("ensmgmt_workers")
    .select("emp_no")
    .limit(1);
  return !error;
}
