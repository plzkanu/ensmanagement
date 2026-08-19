"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { canEditAs, postEnsAction } from "@/lib/client-ens";
import {
  asMatrixCell,
  isTechnicalSupportDept,
  type MatrixPerson,
} from "@/lib/matrix";
import type { SessionUser } from "@/lib/types";

interface MatrixResponse {
  group: string;
  groups: string[];
  grades: string[];
  groupOffices: string[];
  officeSums: Record<
    string,
    { design: number; filled: number; rA: number; rD: number }
  >;
  dashboardData: Record<string, Record<string, unknown>>;
  unregistered?: Record<
    string,
    Array<{ name: string; empNo: string; office: string; dept?: string }>
  >;
  dispatchedEmpNos?: string[];
  deptByEmp?: Record<string, string>;
  me?: SessionUser;
  error?: string;
}

interface DragPayload {
  empNo: string;
  name: string;
  fromOffice: string;
  fromGrade: string;
  pq?: boolean;
  dispatched?: boolean;
  unreg?: boolean;
}

export function DashboardMatrix({
  onChanged,
}: {
  onChanged?: () => void;
}) {
  const [group, setGroup] = useState("원자력");
  const [data, setData] = useState<MatrixResponse | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [dragOver, setDragOver] = useState<string | null>(null);

  async function load(nextGroup = group) {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/ens?section=summary&group=${encodeURIComponent(nextGroup)}`,
      );
      const json = (await res.json()) as MatrixResponse;
      if (!res.ok) throw new Error(json.error || "매트릭스 조회 실패");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "매트릭스 조회 실패");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load(group);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group]);

  const dispatched = useMemo(
    () => new Set(data?.dispatchedEmpNos || []),
    [data?.dispatchedEmpNos],
  );

  const totals = useMemo(() => {
    if (!data) return { design: 0, filled: 0, reserve: 0 };
    return Object.values(data.officeSums || {}).reduce(
      (acc, cur) => ({
        design: acc.design + cur.design,
        filled: acc.filled + cur.filled + cur.rA + cur.rD,
        reserve: acc.reserve + cur.rA + cur.rD,
      }),
      { design: 0, filled: 0, reserve: 0 },
    );
  }, [data]);

  const unregTotal = useMemo(() => {
    if (!data?.unregistered) return 0;
    return data.groupOffices.reduce(
      (n, o) => n + (data.unregistered?.[o]?.length || 0),
      0,
    );
  }, [data]);

  async function handleDrop(
    toOffice: string,
    toGrade: string,
    payload: DragPayload,
  ) {
    if (payload.pq) {
      setError("PQ 인력은 이동할 수 없습니다.");
      return;
    }
    if (payload.dispatched) {
      setError("파견 중인 인력은 이동할 수 없습니다.");
      return;
    }
    if (
      payload.fromOffice === toOffice &&
      payload.fromGrade === toGrade
    ) {
      return;
    }
    setError("");
    setInfo("");
    try {
      await postEnsAction("moveMatrixWorker", {
        move: {
          empNo: payload.empNo,
          name: payload.name,
          fromOffice: payload.fromOffice,
          fromGrade: payload.fromGrade,
          toOffice,
          toGrade,
        },
      });
      setInfo(
        `${payload.name}: ${payload.fromOffice}/${payload.fromGrade} → ${toOffice}/${toGrade}`,
      );
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "이동 실패");
    }
  }

  async function editDesign(office: string, grade: string, current: number | null) {
    if (!canEditAs(data?.me, office)) return;
    const raw = window.prompt(
      `${office} · ${grade} 설계인원 수정`,
      String(current ?? 0),
    );
    if (raw == null) return;
    const design = Number(raw);
    if (!Number.isFinite(design) || design < 0) {
      setError("0 이상의 숫자를 입력해 주세요.");
      return;
    }
    try {
      await postEnsAction("updateMatrixDesign", { office, grade, design });
      setInfo(`${office} ${grade} 설계인원 → ${design}`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "설계인원 수정 실패");
    }
  }

  async function printMatrix(allGroups: boolean) {
    const targets = allGroups ? ["원자력", "화력", "기타"] : [group];
    const stamp = new Date().toLocaleDateString("ko-KR");
    const sheets: string[] = [];

    for (const g of targets) {
      const res = await fetch(
        `/api/ens?section=summary&group=${encodeURIComponent(g)}`,
      );
      const json = (await res.json()) as MatrixResponse;
      if (!res.ok) {
        setError(json.error || "인쇄 데이터 조회 실패");
        return;
      }
      const offices = json.groupOffices || [];
      const grades = json.grades || [];
      const disp = new Set(json.dispatchedEmpNos || []);
      const headOffices = offices
        .map((o) => {
          const x = json.officeSums[o] || {
            design: 0,
            filled: 0,
            rA: 0,
            rD: 0,
          };
          return `<th class="officeH"><span class="officeName">${o}</span><span class="officeStat">설계 ${x.design} · 투입 ${x.filled + x.rA + x.rD}</span></th>`;
        })
        .join("");
      const rows = grades
        .map((gr) => {
          const isRes = gr === "추가투입기술자";
          let dSum = 0;
          let fSum = 0;
          let hasD = false;
          offices.forEach((office) => {
            const cell = asMatrixCell(json.dashboardData[office]?.[gr]);
            if (cell.d != null) {
              dSum += cell.d;
              hasD = true;
            }
            fSum += cell.names.length;
          });
          const cells = offices
            .map((office) => {
              const cell = asMatrixCell(json.dashboardData[office]?.[gr]);
              const names = cell.names
                .map((p) => {
                  const isDisp = !!(p.empNo && disp.has(String(p.empNo)));
                  const cls = [
                    "chip",
                    p.pq ? "pq" : "",
                    isRes ? (isDisp ? "disp" : "res") : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return `<span class="${cls}">${p.n}${p.pq ? '<span class="pqB">PQ</span>' : ""}</span>`;
                })
                .join("");
              const f = cell.names.length;
              let badge = "";
              if (cell.d != null && cell.d > f)
                badge = `<span class="vac">공석${cell.d - f}</span>`;
              if (cell.d != null && f > cell.d)
                badge = `<span class="ovr">+${f - cell.d}</span>`;
              return `<td class="officeCell"><div class="cellPeople">${names || '<span class="mut">-</span>'}</div><div class="cellFoot"><span>설계 <b>${cell.d ?? "-"}</b></span><span>투입 <b>${f}</b></span>${badge}</div></td>`;
            })
            .join("");
          return `<tr class="${isRes ? "resRow" : ""}"><td class="gradeC">${gr}</td><td class="num">${hasD ? dSum : "-"}</td><td class="num">${fSum}</td>${cells}</tr>`;
        })
        .join("");
      let tD = 0;
      let tF = 0;
      const totCells = offices
        .map((o) => {
          const x = json.officeSums[o] || {
            design: 0,
            filled: 0,
            rA: 0,
            rD: 0,
          };
          tD += x.design;
          tF += x.filled + x.rA + x.rD;
          return `<td class="officeCell">설계 ${x.design} · 투입 ${x.filled + x.rA + x.rD} <span class="resTot">예비 ${x.rA + x.rD}</span></td>`;
        })
        .join("");
      sheets.push(
        `<section class="printSheet"><div class="printTitle"><h1>${g}부문 기술원 투입 현황</h1><span>출력일 ${stamp}</span></div><table id="ens-matrix" class="printMx"><thead><tr><th rowspan="2">투입등급</th><th colspan="2">전체</th>${headOffices}</tr><tr><th>설계</th><th>투입</th>${offices.map(() => "<th>성명 / 설계·투입</th>").join("")}</tr></thead><tbody>${rows}<tr class="totRow"><td class="gradeC">합계</td><td class="num">${tD}</td><td class="num">${tF}</td>${totCells}</tr></tbody></table></section>`,
      );
    }

    const area = document.getElementById("ens-matrix-print-area");
    if (!area) return;
    area.innerHTML = sheets.join("");
    area.setAttribute("aria-hidden", "false");
    window.print();
    window.setTimeout(() => {
      area.innerHTML = "";
      area.setAttribute("aria-hidden", "true");
    }, 500);
  }

  function onDragStart(
    event: DragEvent,
    person: MatrixPerson,
    office: string,
    grade: string,
    opts?: { dispatched?: boolean; unreg?: boolean },
  ) {
    if (person.pq || opts?.dispatched || !canEditAs(data?.me, office)) {
      event.preventDefault();
      return;
    }
    const payload: DragPayload = {
      empNo: String(person.empNo || ""),
      name: person.n,
      fromOffice: office,
      fromGrade: grade,
      pq: !!person.pq,
      dispatched: !!opts?.dispatched,
      unreg: !!opts?.unreg,
    };
    event.dataTransfer.setData(
      "application/ens-matrix",
      JSON.stringify(payload),
    );
    event.dataTransfer.effectAllowed = "move";
  }

  function chipClass(
    person: MatrixPerson,
    isReserveRow: boolean,
    techSupport: boolean,
  ) {
    const isDisp = !!(
      person.empNo && dispatched.has(String(person.empNo))
    );
    return [
      "chip",
      person.pq ? "pq" : "",
      isReserveRow ? (isDisp ? "disp" : "res") : "",
      techSupport ? "techSupport" : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return (
    <div className="ens-matrix-panel">
      <div className="ens-matrix-head">
        <div>
          <h2 id="matrixGroupTitle" className="ens-matrix-title">
            {group}부문 기술원 투입 현황
          </h2>
          <p className="ens-matrix-sub">
            칩을 드래그하여 투입등급(관리자는 사업소)을 이동합니다. 설계 숫자를
            클릭하면 수정됩니다.
          </p>
        </div>
        <div className="ens-matrix-toolbar">
          <div className="officeGroupTabs" id="officeGroupTabs">
            {(data?.groups || ["원자력", "화력", "기타", "본사"]).map((g) => (
              <button
                key={g}
                type="button"
                data-group={g}
                onClick={() => setGroup(g)}
                className={group === g ? "on" : ""}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="matrixPrintActions">
            <button
              type="button"
              className="matrixPrintBtn"
              onClick={() => void printMatrix(false)}
            >
              현재 부문 인쇄
            </button>
            <button
              type="button"
              className="matrixPrintBtn all"
              title="원자력·화력·기타를 1장씩 총 3장 출력"
              onClick={() => void printMatrix(true)}
            >
              전체 인쇄
            </button>
          </div>
        </div>
      </div>

      <div className="lgd">
        <span className="chip pq">
          이름<span className="pqB">PQ</span>
        </span>
        교체불가
        <span className="chip">이름</span>
        설계투입
        <span className="chip res">이름</span>
        예비 가용
        <span className="chip disp">이름</span>
        파견중
        <span className="chip techSupport res">이름</span>
        기술지원(공무)
        <span className="vac">공석1</span>
        미충원
      </div>

      {error ? (
        <p className="ens-matrix-msg err">{error}</p>
      ) : null}
      {info ? <p className="ens-matrix-msg ok">{info}</p> : null}

      {isLoading || !data ? (
        <p className="ens-matrix-loading">불러오는 중...</p>
      ) : (
        <div id="matrixWrap" className="ens-matrix-wrap">
          <table id="ens-matrix">
            <colgroup>
              <col className="gradeCol" />
              <col className="sumCol" />
              <col className="sumCol" />
              {data.groupOffices.map((o) => (
                <col key={o} className="officeCol" />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2}>투입등급</th>
                <th colSpan={2}>전체</th>
                {data.groupOffices.map((office) => {
                  const sum = data.officeSums[office] || {
                    design: 0,
                    filled: 0,
                    rA: 0,
                    rD: 0,
                  };
                  return (
                    <th key={office} className="officeH">
                      <span className="officeName">{office}</span>
                      <span className="officeStat">
                        설계 {sum.design} · 투입{" "}
                        {sum.filled + sum.rA + sum.rD}
                      </span>
                    </th>
                  );
                })}
              </tr>
              <tr>
                <th>설계</th>
                <th>투입</th>
                {data.groupOffices.map((office) => (
                  <th key={`${office}-sub`}>성명 / 설계·투입</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.grades.map((grade) => {
                const isRes = grade === "추가투입기술자";
                let designSum = 0;
                let filledSum = 0;
                let hasDesign = false;
                data.groupOffices.forEach((office) => {
                  const cell = asMatrixCell(
                    data.dashboardData[office]?.[grade],
                  );
                  if (cell.d != null) {
                    designSum += cell.d;
                    hasDesign = true;
                  }
                  filledSum += cell.names.length;
                });

                return (
                  <tr key={grade} className={isRes ? "resRow" : undefined}>
                    <td className="gradeC">{grade}</td>
                    <td className="num">{hasDesign ? designSum : "-"}</td>
                    <td className="num">{filledSum}</td>
                    {data.groupOffices.map((office) => {
                      const cell = asMatrixCell(
                        data.dashboardData[office]?.[grade],
                      );
                      const filled = cell.names.length;
                      const key = `${office}::${grade}`;
                      const editable = canEditAs(data.me, office);
                      const vacancy =
                        cell.d != null && cell.d > filled
                          ? cell.d - filled
                          : 0;
                      const over =
                        cell.d != null && filled > cell.d
                          ? filled - cell.d
                          : 0;

                      return (
                        <td
                          key={key}
                          className={`officeCell${dragOver === key ? " tgt" : ""}`}
                          data-o={office}
                          data-g={grade}
                          onDragOver={(e) => {
                            if (!editable) return;
                            e.preventDefault();
                            setDragOver(key);
                          }}
                          onDragLeave={() =>
                            setDragOver((prev) =>
                              prev === key ? null : prev,
                            )
                          }
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOver(null);
                            const raw = e.dataTransfer.getData(
                              "application/ens-matrix",
                            );
                            if (!raw) return;
                            try {
                              const payload = JSON.parse(raw) as DragPayload;
                              void handleDrop(office, grade, payload);
                            } catch {
                              setError("드롭 데이터 해석에 실패했습니다.");
                            }
                          }}
                        >
                          <div className="cellPeople">
                            {cell.names.length === 0 ? (
                              <span className="mut">-</span>
                            ) : (
                              cell.names.map((person) => {
                                const isDisp = !!(
                                  person.empNo &&
                                  dispatched.has(String(person.empNo))
                                );
                                const tech =
                                  isRes &&
                                  isTechnicalSupportDept(
                                    data.deptByEmp?.[
                                      String(person.empNo || "")
                                    ],
                                  );
                                const canDrag =
                                  editable && !person.pq && !isDisp;
                                return (
                                  <span
                                    key={`${person.empNo || person.n}-${grade}`}
                                    className={chipClass(
                                      person,
                                      isRes,
                                      tech,
                                    )}
                                    draggable={canDrag}
                                    title={
                                      tech
                                        ? "기술지원팀(공무) 지정인원"
                                        : person.pq
                                          ? "PQ 인력 · 교체불가"
                                          : isDisp
                                            ? "파견중"
                                            : `${person.n} (${person.empNo || "-"})`
                                    }
                                    onDragStart={(e) =>
                                      onDragStart(
                                        e,
                                        person,
                                        office,
                                        grade,
                                        { dispatched: isDisp },
                                      )
                                    }
                                  >
                                    {person.n}
                                    {person.pq ? (
                                      <span className="pqB">PQ</span>
                                    ) : null}
                                  </span>
                                );
                              })
                            )}
                          </div>
                          <div className="cellFoot">
                            <span>
                              설계{" "}
                              <b>
                                {editable && cell.d !== null ? (
                                  <button
                                    type="button"
                                    className="dNum edit"
                                    onClick={() =>
                                      void editDesign(office, grade, cell.d)
                                    }
                                  >
                                    {cell.d}
                                  </button>
                                ) : cell.d == null ? (
                                  editable ? (
                                    <button
                                      type="button"
                                      className="dNum edit"
                                      onClick={() =>
                                        void editDesign(office, grade, null)
                                      }
                                    >
                                      -
                                    </button>
                                  ) : (
                                    "-"
                                  )
                                ) : (
                                  cell.d
                                )}
                              </b>
                            </span>
                            <span>
                              투입 <b>{filled}</b>
                            </span>
                            {vacancy > 0 ? (
                              <span className="vac">공석{vacancy}</span>
                            ) : null}
                            {over > 0 ? (
                              <span className="ovr">+{over}</span>
                            ) : null}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}

              <tr className="unregRow">
                <td className="gradeC">미등록</td>
                <td className="num">-</td>
                <td className="num">{unregTotal}</td>
                {data.groupOffices.map((office) => {
                  const list = data.unregistered?.[office] || [];
                  const editable = canEditAs(data.me, office);
                  const key = `${office}::미등록`;
                  return (
                    <td
                      key={key}
                      className={`officeCell${dragOver === key ? " tgt" : ""}`}
                      onDragOver={(e) => {
                        if (!editable) return;
                        e.preventDefault();
                        setDragOver(key);
                      }}
                      onDragLeave={() =>
                        setDragOver((prev) => (prev === key ? null : prev))
                      }
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(null);
                        // drop onto 미등록 not supported as target grade assign
                      }}
                    >
                      <div className="cellPeople">
                        {list.length === 0 ? (
                          <span className="unregEmpty">-</span>
                        ) : (
                          list.map((r) => (
                            <span
                              key={r.empNo}
                              className="chip unreg"
                              draggable={editable}
                              title={`${r.empNo} · ${r.dept || ""} · 드래그하여 투입등급 지정`}
                              onDragStart={(e) =>
                                onDragStart(
                                  e,
                                  { n: r.name, empNo: r.empNo },
                                  office,
                                  "미등록",
                                  { unreg: true },
                                )
                              }
                            >
                              {r.name}
                            </span>
                          ))
                        )}
                      </div>
                      {list.length > 0 ? (
                        <span className="unregInfo">
                          사원명부 기준 · 대시보드 미배치 {list.length}명
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>

              <tr className="totRow">
                <td className="gradeC">합계</td>
                <td className="num">{totals.design}</td>
                <td className="num">{totals.filled}</td>
                {data.groupOffices.map((office) => {
                  const x = data.officeSums[office] || {
                    design: 0,
                    filled: 0,
                    rA: 0,
                    rD: 0,
                  };
                  return (
                    <td key={`${office}-tot`} className="officeCell">
                      설계 {x.design} · 투입 {x.filled + x.rA + x.rD}{" "}
                      <span className="resTot">예비 {x.rA + x.rD}</span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div
        id="ens-matrix-print-area"
        className="ens-matrix-print-root"
        aria-hidden="true"
      />
    </div>
  );
}
