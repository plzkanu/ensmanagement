"use client";

import type { Qualification } from "@/lib/types";

function officeLabel(v: string) {
  const s = String(v || "-");
  return /사업소$|본부$|팀$/.test(s) ? s : `${s}사업소`;
}

function shortDate(v?: string) {
  if (!v) return "-";
  return v.replace(/-/g, ".");
}

function dateKr(v?: string) {
  if (!v) {
    const d = new Date();
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  }
  const [y, m, day] = v.split("-");
  if (!y || !m || !day) return v;
  return `${Number(y)}년 ${Number(m)}월 ${Number(day)}일`;
}

function levelFromItem(it: string) {
  if (/L3/i.test(it)) return "III";
  if (/L2/i.test(it)) return "II";
  if (/L1/i.test(it)) return "I";
  return "-";
}

export function CertificatePrintModal({
  qualification,
  onClose,
}: {
  qualification: Qualification;
  onClose: () => void;
}) {
  const issueDate =
    qualification.issueDate || new Date().toISOString().slice(0, 10);

  return (
    <div className="ens-cert-overlay fixed inset-0 z-[60] overflow-y-auto bg-slate-900/70 p-4">
      <div className="mx-auto max-w-[1120px]">
        <div className="ens-cert-toolbar sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div>
            <h2 className="text-sm font-semibold text-[#004b87]">
              자격인증서 미리보기 · {qualification.n}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              인쇄 / PDF 저장으로 HWP 대체 양식을 출력합니다.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white hover:bg-[#003a6b]"
            >
              인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              닫기
            </button>
          </div>
        </div>

        <div className="ens-cert-print-root">
          <section className="ens-cert-page ens-cert-certificate mx-auto mb-6 bg-white text-black shadow-lg">
            <div className="ens-cert-frame">
              <div className="ens-cert-no">
                제　{qualification.cno || "발급예정"}　호
              </div>
              <div className="ens-cert-title">자격인증서</div>
              <div className="ens-cert-fields">
                <div className="ens-cert-field">
                  <span className="ens-cert-label">성　　명 :</span>
                  <b>{qualification.n}</b>
                </div>
                <div className="ens-cert-field">
                  <span className="ens-cert-label">사　　번 :</span>
                  <b>{qualification.sn || "-"}</b>
                </div>
                <div className="ens-cert-field">
                  <span className="ens-cert-label">소　　속 :</span>
                  <b>{officeLabel(qualification.o)}</b>
                </div>
                <div className="ens-cert-field">
                  <span className="ens-cert-label">자격분야 :</span>
                  <b>계측분야</b>
                </div>
                <div className="ens-cert-field">
                  <span className="ens-cert-label">자격종목 :</span>
                  <b>{qualification.it}</b>
                </div>
                <div className="ens-cert-field">
                  <span className="ens-cert-label">등　　급 :</span>
                  <b>LEVEL {levelFromItem(qualification.it)}</b>
                </div>
                <div className="ens-cert-field">
                  <span className="ens-cert-label">유효기간 :</span>
                  <b>
                    {shortDate(qualification.acq)} ~{" "}
                    {shortDate(qualification.e)}
                  </b>
                </div>
              </div>
              <div className="ens-cert-statement">
                상기 직원은 기술행정절차서 정비원 자격관리
                <br />
                SES-원공-기행-4에 의거 자격을 인증함.
              </div>
              <div className="ens-cert-date">{dateKr(issueDate)}</div>
              <div className="ens-cert-issuer">
                주식회사 수산이앤에스 대표이사{" "}
                <span className="ens-cert-seal">
                  대표이사
                  <br />
                  직인
                </span>
              </div>
            </div>
          </section>

          <section className="ens-cert-page ens-cert-review mx-auto bg-white text-black shadow-lg">
            <h3 className="ens-review-title">자격심사 및 인정기록서</h3>
            <p className="ens-review-section">1. 인적사항</p>
            <table className="ens-review-table">
              <thead>
                <tr>
                  <th>소속</th>
                  <th>사번</th>
                  <th>성명</th>
                  <th>자격</th>
                  <th>이력상태</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{qualification.o}</td>
                  <td>{qualification.sn || "-"}</td>
                  <td>{qualification.n}</td>
                  <td>{qualification.it}</td>
                  <td>{qualification.historyStatus || "-"}</td>
                </tr>
              </tbody>
            </table>
            <p className="ens-review-section">2. 자격 정보</p>
            <table className="ens-review-table">
              <thead>
                <tr>
                  <th>증서번호</th>
                  <th>취득일</th>
                  <th>만료일</th>
                  <th>발급일</th>
                  <th>발급기관</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{qualification.cno || "-"}</td>
                  <td>{qualification.acq || "-"}</td>
                  <td>{qualification.e || "-"}</td>
                  <td>{qualification.issueDate || "-"}</td>
                  <td>{qualification.issuer || "-"}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-8 text-center text-sm font-semibold">
              위와 같이 자격심사 및 인정 결과를 기록함.
            </p>
            <p className="mt-4 text-center text-sm">{dateKr(issueDate)}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
