export function reviewInstagramConnectCopy(
  reviewHost: boolean,
  connected: boolean,
  ko: boolean,
): { label: string; hint: string | null } | null {
  if (!reviewHost) {
    if (connected) {
      return {
        label: ko ? "Instagram 재연결" : "Reconnect Instagram",
        hint: null,
      };
    }
    return { label: ko ? "Instagram 연결" : "Connect Instagram", hint: null };
  }
  if (!connected) {
    return {
      label: ko ? "Facebook으로 Instagram 연결" : "Connect Instagram with Facebook",
      hint: null,
    };
  }
  return {
    label: ko ? "Facebook으로 Instagram 재연결" : "Reconnect Instagram with Facebook",
    hint: ko
      ? "기존 연결과 공개 작품 설정을 유지하면서 다시 인증합니다."
      : "This starts Facebook login again and keeps the current connection, posts, and publication choices.",
  };
}
