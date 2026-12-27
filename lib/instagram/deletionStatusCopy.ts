import type { LegalSection } from "@/app/components/legal/LegalDocument";

export type DeletionStatusView =
  | { kind: "missing_code" }
  | { kind: "not_found" }
  | { kind: "unavailable" }
  | { kind: "received" }
  | { kind: "completed" };

/** Readable status text. It never includes an Instagram user id, token, or secret. */
export function deletionStatusSections(view: DeletionStatusView): LegalSection[] {
  if (view.kind === "missing_code") {
    return [
      {
        heading: "Deletion status",
        body: ["Add the confirmation code from Meta to this address to see the status of a deletion request."],
      },
      {
        heading: "삭제 상태",
        body: ["Meta가 보낸 확인 코드를 이 주소에 붙이면 삭제 요청 상태를 볼 수 있습니다."],
      },
    ];
  }
  if (view.kind === "not_found") {
    return [
      {
        heading: "Deletion status",
        body: ["ROB has no deletion request for that confirmation code."],
      },
      {
        heading: "삭제 상태",
        body: ["이 확인 코드에 해당하는 삭제 요청이 없습니다."],
      },
    ];
  }
  if (view.kind === "unavailable") {
    return [
      {
        heading: "Deletion status",
        body: [
          "ROB could not read the deletion status. Email contactnoaslab@gmail.com and include the confirmation code.",
        ],
      },
      {
        heading: "삭제 상태",
        body: ["삭제 상태를 읽지 못했습니다. 확인 코드를 적어 contactnoaslab@gmail.com 으로 보내 주세요."],
      },
    ];
  }
  if (view.kind === "received") {
    return [
      {
        heading: "Deletion status",
        body: [
          "ROB received this deletion request. It is not complete. Instagram data from Meta has not been confirmed deleted, and the ROB account was not deleted.",
        ],
      },
      {
        heading: "삭제 상태",
        body: ["이 삭제 요청은 접수되었습니다. 아직 완료되지 않았습니다. Meta에서 받은 Instagram 데이터가 삭제되었다는 확인은 없으며, ROB 계정도 삭제되지 않았습니다."],
      },
    ];
  }
  return [
    {
      heading: "Deletion status",
      body: [
        "This deletion request is complete. Instagram data ROB received from Meta for this request was deleted. The ROB account was not deleted.",
      ],
    },
    {
      heading: "삭제 상태",
      body: ["이 삭제 요청은 완료되었습니다. 이 요청으로 Meta에서 받은 Instagram 데이터는 삭제되었습니다. ROB 계정은 삭제되지 않았습니다."],
    },
  ];
}
