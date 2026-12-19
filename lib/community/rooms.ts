export const TOPIC_ROOM_NAME = "rebepoq 주제";
export const READING_ROOM_NAME = "예술 독서 모임";
export const GENERAL_ROOM_NAME = "자유게시판";

export type CommunityRoom = "topic" | "reading";

export function communityRoom(value: unknown): CommunityRoom {
  return value === "reading" ? "reading" : "topic";
}

export function communityBoardKey(value: string | null | undefined): "topic" | "reading" | "general" {
  if (value === "general") return "general";
  if (value === "reading") return "reading";
  return "topic";
}

const ACTIVE_ROOM_STATUS = new Set(["OPEN", "DISCUSSION", "CREATION", "SUBMISSION"]);

export function currentRoomTopic<T extends { room: string; status: string; startsAt: Date | string }>(
  topics: T[],
  room: CommunityRoom,
): T | null {
  const matches = topics.filter((topic) => (
    ACTIVE_ROOM_STATUS.has(topic.status)
    && (room === "reading" ? topic.room === "reading" : topic.room !== "reading")
  ));
  matches.sort((left, right) => new Date(right.startsAt).getTime() - new Date(left.startsAt).getTime());
  return matches[0] ?? null;
}
