export interface EtisSpecialtyRow {
  id: number;
  specialtyName: string;
  gradeName: string;
  isActive: boolean;
}

export interface EtisWorkerInfo {
  empId: string;
  name: string;
  birthNumberFront: string;
  hireDate: string | null;
  isActive: boolean;
  specialties: EtisSpecialtyRow[];
}

export interface EtisWorkerDetail {
  /** ETIS 사용자 행이 없으면 null */
  profile: EtisWorkerInfo | null;
  /** 설정/조회 오류 메시지 (UI에 안내, 상세 조회는 계속) */
  warning?: string;
}
