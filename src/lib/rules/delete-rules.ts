/**
 * 삭제와 비활성화의 구분 (순수 함수, DB와 무관)
 *
 * - 삭제(완전 삭제): 잘못 입력한 기록을 DB에서 지운다. 되돌릴 수 없고, 지운 내용은 변경 이력에 남긴다.
 * - 비활성화·해촉: 실제로 있었지만 지금은 해당하지 않는 기록. 행을 남겨 둔다.
 *
 * 위촉 건은 같은 위원회·같은 인물의 기록 중 "가장 최근 건"만 지울 수 있다(이어진 기록이 끊기지 않게).
 * 연임·직위변경 건을 지우면 그 건을 만들며 끝냈던 바로 앞 건을 다시 재임 중으로 되돌린다.
 * 위원회는 위촉 기록(해촉 포함)과 회의내역이 하나도 없을 때만 지울 수 있다.
 */

export type ChainAppoint = {
  appointId: string;
  kind: "NEW" | "REAPPOINT" | "BY_ELECT" | "POS_CHANGE";
  start: Date;
  active: boolean;
  endReason: "EXPIRED" | "RESIGNED" | "DISMISSED" | "POS_CHANGE" | "ETC" | null;
};

/** 이 건을 만들 때 앞 건을 끝낸 사유 (연임 → 임기만료, 직위변경 → 직위변경) */
const PREV_END_REASON: Partial<Record<ChainAppoint["kind"], ChainAppoint["endReason"]>> = {
  REAPPOINT: "EXPIRED",
  POS_CHANGE: "POS_CHANGE",
};

/**
 * 위촉 건 삭제 계획.
 * @param chain 같은 위원회·같은 인물의 위촉 건 전부 (순서 무관)
 * @returns 삭제할 수 없으면 { error }, 가능하면 되살릴 앞 건 { restoreId }
 */
export function appointDeletePlan(
  chain: ChainAppoint[],
  appointId: string,
): { error: string } | { restoreId: string | null } {
  const sorted = [...chain].sort(
    (x, y) => x.start.getTime() - y.start.getTime() || x.appointId.localeCompare(y.appointId),
  );
  const idx = sorted.findIndex((x) => x.appointId === appointId);
  if (idx < 0) return { error: "위촉 건을 찾을 수 없습니다." };
  if (idx !== sorted.length - 1) {
    return { error: "이 건 뒤에 이어진 기록(연임·직위변경 등)이 있어 지울 수 없습니다. 가장 최근 건부터 지우세요." };
  }
  const target = sorted[idx];
  const prev = sorted[idx - 1];
  const reason = PREV_END_REASON[target.kind];
  if (prev && reason && !prev.active && prev.endReason === reason) return { restoreId: prev.appointId };
  return { restoreId: null };
}

/** 위촉 건을 지운 뒤 남은 참조 수로 소속직위·인물을 함께 지울지 */
export function orphanCleanup(refs: { posRefs: number; personRefs: number }): {
  deletePos: boolean;
  deletePerson: boolean;
} {
  return { deletePos: refs.posRefs === 0, deletePerson: refs.personRefs === 0 };
}

/** 위원회 삭제 가능 여부. 가능하면 null. 위촉 기록·회의내역이 하나라도 있으면 실제로 운영된 위원회로 본다 */
export function commDeleteBlock(appointCount: number, meetingCount = 0): string | null {
  if (appointCount > 0) {
    return "위촉 기록(해촉 포함)이 있는 위원회는 지울 수 없습니다. 폐지된 위원회는 비활성화하세요.";
  }
  if (meetingCount > 0) {
    return "회의내역이 있는 위원회는 지울 수 없습니다. 잘못 입력한 회의를 먼저 지우거나, 폐지된 위원회는 비활성화하세요.";
  }
  return null;
}
