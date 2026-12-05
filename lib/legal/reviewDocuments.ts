import type { LegalSection } from "@/app/components/legal/LegalDocument";

export const LEGAL_UPDATED = "5 December 2026";

const operator = [
  "ROB (Role of Bridge) is operated by 노아스(noartspecial), a sole proprietorship and a simplified taxpayer. It is not a corporation.",
  "Business registration number: 412-07-64531. Representative: 홍양화. Place of business: 서울특별시 광진구 용마산로2길 8-10, B2호(중곡동). Opened: 5 November 2024.",
  "Operator site: https://noasart.kr. Service site: https://rob-roleofbridge.com.",
  "Privacy and deletion requests: contactnoaslab@gmail.com. General mail shown for ROB: contact@rob-roleofbridge.com. Automatic mail uses noreply@rob-roleofbridge.com. This page does not claim that an inbox test was completed.",
];

export const privacySections: LegalSection[] = [
  { heading: "Who operates ROB", body: operator },
  {
    heading: "Account information",
    body: [
      "When a person joins ROB, the service stores an email address, a password hash, a role, and the time the account was created.",
      "An artist profile can also store a public artist id, name, year started, genre, country, city, website, biography, portfolio URL, profile image, work note, and an optional Instagram handle typed by the artist. The typed handle is a profile label. It is not the connected account.",
      "Account records are kept while the account exists. The software has no self-serve button and no scheduled job that deletes the whole account.",
    ],
  },
  {
    heading: "Instagram account information",
    body: [
      "Instagram connection is not part of joining ROB, and publishing this page does not turn it on. When a registered artist connects an account, ROB stores that artist’s Instagram user id, username, account type, connection status, and sync settings.",
      "ROB collects Instagram posts only from accounts a registered member connects. It does not collect posts from people who have not connected an account, and it does not sell Instagram user data.",
    ],
  },
  {
    heading: "Post information",
    body: [
      "A connected import can store the post id, permalink, publication time, media type, caption, hashtags, a short-lived media address cache, the artist’s publication choice, and the time that choice was made.",
      "Captions and hashtags are stored so the member’s own posts can be found in ROB search. This indexing is limited to posts imported from a connected member. ROB does not run Instagram’s public hashtag search.",
      "An official embed does not copy the image or video into ROB. A signed-in embed preview is requested for display and is not saved.",
    ],
  },
  {
    heading: "Access tokens",
    body: [
      "An OAuth access token is encrypted with AES-256-GCM before it is stored. The encrypted value is not sent to the browser.",
      "A long-lived token can be refreshed while it is still valid. ROB does not request permission to publish posts, send messages, or manage comments.",
    ],
  },
  {
    heading: "Why the data is used",
    body: [
      "Account data is used to sign the artist in and to show the profile the artist created.",
      "Instagram data is used so the connected artist can import their own posts, choose which ones may be shown on ROB, and later withdraw that choice.",
      "The artist decides which posts are eligible for public display. A post that is public on Instagram is not public on ROB until the artist publishes it here.",
    ],
  },
  {
    heading: "Publication and withdrawal",
    body: [
      "The starting setting is selected publication. Imported posts stay private until the artist publishes the ones they choose.",
      "The artist can instead keep every imported post private, publish posts that carry tags they chose, or automatically publish posts created after they turn that setting on. Posts that were already private stay private when the setting changes.",
      "Withdrawing one post clears its publication consent. The post remains in the artist’s collection and is no longer eligible for public display.",
      "Home, search, and the public profile can show an imported post only while the connection is active, the artist has published it, and ROB has separately switched public display on. These legal pages do not switch public display on.",
    ],
  },
  {
    heading: "Disconnect, and what remains",
    body: [
      "Disconnecting inside ROB, or removing the app when Meta sends a deauthorize notice, removes the access token, caption, hashtags, cached media addresses, and publication consent.",
      "The connection record and the post identifier remain. The record can still hold the Instagram user id, username, account type, connection times, post id, permalink, publication time, and media type. The post is marked disconnected and is not shown as public.",
      "Those remaining identifiers are kept so the post is not treated as a newly published import on a later sync. No scheduled job deletes them, and no fixed retention period is implemented. They stay until a Meta data-deletion request removes them, or until contactnoaslab@gmail.com is asked to erase them. That email request is handled by a person.",
    ],
  },
  {
    heading: "Meta data deletion",
    body: [
      "A Meta data-deletion request is not a disconnect. Meta’s callback rule is to delete data the app received from Meta about that person. The status must not be marked complete before that deletion succeeds.",
      "When the signed request is valid, ROB deletes the matching connection, username, token, post rows, post ids, permalinks, captions, hashtags, and media-address cache. The ROB account, profile, portfolio PDF, and work notes are not deleted.",
      "The request is marked complete only after that deletion succeeds. If it fails, the request stays received. The status record keeps the confirmation code and the Instagram user id so the same request can be recognized. The status response does not display that user id.",
      "The production callback address is not changed with this page. Until that separate release, deletion of Instagram data or of the whole ROB account is requested by emailing contactnoaslab@gmail.com.",
    ],
  },
  {
    heading: "Where processing happens",
    body: [
      "The live site is served by Vercel. A response from https://rob-roleofbridge.com identified Vercel compute region iad1, in the United States, behind the Seoul edge.",
      "The production database documented for this service is Supabase PostgreSQL in AWS region ap-south-1, Mumbai, India. Account and content records are stored there while the account exists.",
      "Service email can be sent through Resend from noreply@rob-roleofbridge.com. The country where Resend stores a message is not recorded in this service, so it is not stated here.",
      "Uploaded files can be stored with Vercel Blob when that storage is configured. Its region is not recorded here.",
      "Instagram data is requested from Meta only after the artist authorizes the connection.",
    ],
  },
  {
    heading: "개인정보처리방침",
    body: [
      "ROB (Role of Bridge)의 운영 주체는 개인사업자 노아스(noartspecial)이며, 간이과세자입니다. 법인이 아닙니다.",
      "사업자등록번호는 412-07-64531입니다. 대표자는 홍양화입니다. 사업장 소재지는 서울특별시 광진구 용마산로2길 8-10, B2호(중곡동)입니다. 개업일은 2024년 11월 5일입니다.",
      "운영자 웹사이트는 https://noasart.kr 이고, 서비스 웹사이트는 https://rob-roleofbridge.com 입니다.",
      "개인정보와 삭제 요청은 contactnoaslab@gmail.com 으로 받습니다. ROB 일반 안내 주소는 contact@rob-roleofbridge.com 이고, 자동 발송 주소는 noreply@rob-roleofbridge.com 입니다. 이 문서는 그 사서함의 수신·회신 시험을 마쳤다고 말하지 않습니다.",
      "회원가입 시 이메일, 비밀번호 해시, 역할, 가입 시각을 저장합니다. 작가 프로필에는 작가 아이디, 이름, 활동 시작 연도, 장르, 국가, 도시, 웹사이트, 소개, 포트폴리오 주소, 프로필 이미지, 작업 노트, 작가가 직접 입력한 Instagram 아이디가 저장될 수 있습니다. 직접 입력한 아이디는 프로필 표기이며 연결된 계정이 아닙니다.",
      "계정 기록은 계정이 있는 동안 보관합니다. 계정 전체를 스스로 지우는 버튼이나, 계정 전체를 주기적으로 지우는 작업은 없습니다.",
      "Instagram 연결은 가입 조건이 아니며, 이 문서를 공개해도 연결 기능이 켜지지 않습니다. 등록한 작가가 계정을 연결하면 그 작가의 Instagram 사용자 아이디, 사용자 이름, 계정 유형, 연결 상태, 동기화 설정을 저장합니다. 회원이 직접 연결한 계정만 수집합니다. 연결하지 않은 사람의 게시물은 수집하지 않고, Instagram 사용자 데이터를 판매하지 않습니다.",
      "연결된 수집에는 게시물 아이디, 퍼머링크, 게시 시각, 미디어 유형, 캡션, 해시태그, 짧은 수명의 미디어 주소 캐시, 작가의 공개 선택과 그 시각이 포함될 수 있습니다. 캡션과 해시태그는 연결된 회원의 게시물을 ROB 검색에서 찾도록 저장합니다. Instagram의 공개 해시태그 검색은 호출하지 않습니다.",
      "공식 임베드는 이미지나 영상을 ROB에 복사하지 않습니다. 로그인한 작가의 임베드 미리보기는 표시용으로만 받고 저장하지 않습니다.",
      "액세스 토큰은 AES-256-GCM으로 암호화해 저장하고 브라우저로 보내지 않습니다. 게시, 메시지, 댓글 관리 권한은 요청하지 않습니다.",
      "Instagram 데이터는 연결된 작가가 자신의 게시물을 가져와 ROB에 보일 작품을 고르고, 그 선택을 철회하는 데 씁니다. Instagram에서 공개된 게시물도 작가가 ROB에서 공개하기 전에는 ROB의 공개 대상이 아닙니다.",
      "처음 설정은 선택 공개입니다. 가져온 게시물은 작가가 고르기 전까지 비공개입니다. 작가는 모든 게시물을 비공개로 두거나, 고른 태그가 있는 게시물을 공개하거나, 그 설정을 켠 뒤에 올라온 게시물만 자동 공개할 수 있습니다. 설정을 바꿔도 이미 비공개였던 게시물은 비공개로 남습니다.",
      "게시물 하나의 공개를 철회하면 그 게시물의 공개 동의가 지워집니다. 게시물은 작가의 수집 목록에 남고 공개 대상에서는 빠집니다.",
      "ROB 안에서 연결을 해제하거나, Meta의 deauthorize 통지를 받으면 토큰, 캡션, 해시태그, 캐시된 미디어 주소, 공개 동의를 지웁니다. 연결 기록과 게시물 식별자는 남습니다. 여기에는 Instagram 사용자 아이디, 사용자 이름, 계정 유형, 연결 시각, 게시물 아이디, 퍼머링크, 게시 시각, 미디어 유형이 포함될 수 있습니다. 게시물은 연결 해제 상태가 되어 공개되지 않습니다.",
      "남은 식별자는 이후 동기화에서 그 게시물을 새로 공개한 게시물로 다루지 않기 위해 보관합니다. 이를 지우는 예약 작업은 없고, 고정된 보관 기간도 구현되어 있지 않습니다. Meta 데이터 삭제 요청이 지우거나, contactnoaslab@gmail.com 으로 삭제를 요청해 사람이 처리할 때까지 남습니다.",
      "Meta의 데이터 삭제 요청은 연결 해제와 다릅니다. Meta에서 받은 그 사람의 데이터를 지운 뒤에만 완료로 표시합니다. 서명이 맞으면 연결, 사용자 이름, 토큰, 게시물 행, 게시물 아이디, 퍼머링크, 캡션, 해시태그, 미디어 주소 캐시를 지웁니다. ROB 계정, 프로필, 포트폴리오 PDF, 작업 노트는 지우지 않습니다.",
      "삭제가 성공한 뒤에만 요청을 완료로 표시합니다. 실패하면 접수 상태로 남습니다. 상태 기록에는 확인 코드와 Instagram 사용자 아이디가 남아 같은 요청을 알아보는 데 쓰입니다. 상태 응답에는 그 사용자 아이디를 보여 주지 않습니다.",
      "이 문서를 공개하면서 운영 콜백 주소를 바꾸지 않습니다. 그 전환 전까지 Instagram 데이터 삭제와 ROB 계정 전체 삭제는 contactnoaslab@gmail.com 으로 요청합니다.",
      "운영 사이트는 Vercel이 제공합니다. https://rob-roleofbridge.com 응답의 Vercel 식별자는 미국 iad1 컴퓨트와 서울 엣지를 가리켰습니다. 이 서비스의 운영 데이터베이스로 기록된 저장소는 인도 뭄바이, AWS 리전 ap-south-1의 Supabase PostgreSQL입니다. 계정과 콘텐츠 기록은 계정이 있는 동안 거기에 둡니다.",
      "서비스 메일은 Resend를 통해 noreply@rob-roleofbridge.com 에서 보낼 수 있습니다. Resend가 메일을 저장하는 국가는 이 서비스에 기록되어 있지 않아 적지 않습니다. 파일은 Vercel Blob이 설정된 경우 거기에 둘 수 있으며, 그 리전도 여기에 기록되어 있지 않습니다. Instagram 데이터는 작가가 연결을 승인한 뒤에만 Meta에 요청합니다.",
    ],
  },
];

export const termsSections: LegalSection[] = [
  { heading: "The service", body: ["ROB lets registered artists show work and find opportunities. Joining ROB does not require an Instagram connection.", ...operator] },
  {
    heading: "How work is shown",
    body: [
      "Direct upload of an artwork file is not part of ROB.",
      "A registered artist can connect their own Instagram account after that connection is offered. ROB imports posts from that connected account only. Imported posts stay private until the artist publishes them, unless the artist has chosen automatic publication for posts created after that choice.",
      "A portfolio PDF and work notes are records the artist keeps on ROB. They are not Instagram posts, and an official embed preview does not save the Instagram file.",
    ],
  },
  {
    heading: "Artist control",
    body: [
      "The artist chooses what is eligible for display. ROB does not publish an Instagram post merely because the post is public on Instagram.",
      "The artist can withdraw a published post. Withdrawal clears that post’s publication consent and removes it from public display.",
      "Disconnecting Instagram removes the access token and the stored caption, hashtags, media-address cache, and publication consent. The connection record and post identifier can remain, as the privacy page explains.",
    ],
  },
  {
    heading: "What ROB does not do",
    body: [
      "ROB does not collect posts from Instagram accounts that a registered member has not connected.",
      "ROB does not sell Instagram user data and does not post, comment, or send messages on Instagram for the artist.",
      "Publishing these terms does not turn on Instagram import, public display, search, or scheduled sync, and it does not change the works shown on the current home page.",
    ],
  },
  {
    heading: "이용약관",
    body: [
      "ROB는 등록한 작가가 작품을 보여주고 기회를 찾도록 돕습니다. Instagram 연결은 가입 조건이 아닙니다. 운영 주체는 개인사업자 노아스(noartspecial)이며 법인이 아닙니다.",
      "작품 파일의 직접 업로드는 ROB의 기능이 아닙니다.",
      "계정 연결이 제공된 뒤, 등록한 작가는 자신의 Instagram 계정을 연결할 수 있습니다. ROB는 그 연결된 계정의 게시물만 가져옵니다. 가져온 게시물은, 작가가 그 선택 이후에 올라온 게시물의 자동 공개를 켜지 않는 한, 작가가 공개하기 전까지 비공개입니다.",
      "포트폴리오 PDF와 작업 노트는 작가가 ROB에 두는 기록입니다. Instagram 게시물이 아니며, 공식 임베드 미리보기는 Instagram 파일을 저장하지 않습니다.",
      "공개 대상은 작가가 고릅니다. Instagram에서 공개된 게시물이라는 이유만으로 ROB에 올리지 않습니다. 공개한 게시물은 철회할 수 있고, 철회하면 그 게시물의 공개 동의가 지워지고 공개 화면에서 빠집니다.",
      "Instagram 연결을 해제하면 액세스 토큰과 저장된 캡션, 해시태그, 미디어 주소 캐시, 공개 동의가 삭제됩니다. 연결 기록과 게시물 식별자는 개인정보처리방침에 적은 대로 남을 수 있습니다.",
      "회원이 연결하지 않은 계정은 수집하지 않습니다. Instagram 사용자 데이터를 판매하지 않으며, 작가를 대신해 게시하거나 댓글을 달거나 메시지를 보내지 않습니다.",
      "이 약관을 게시해도 Instagram 가져오기, 공개 표시, 검색, 자동 동기화는 켜지지 않으며, 현재 홈에 보이는 작품도 바뀌지 않습니다.",
    ],
  },
];

export const deletionSections: LegalSection[] = [
  {
    heading: "Two different requests",
    body: [
      "Deleting Instagram data and deleting a ROB account are different requests. Email contactnoaslab@gmail.com from the address on the ROB account and say which one you want.",
      "There is no self-serve control that deletes the entire ROB account. A person handles that email. An inbox delivery test is not claimed on this page.",
    ],
  },
  {
    heading: "Withdraw one post",
    body: [
      "A signed-in artist can withdraw a post without disconnecting Instagram. ROB clears that post’s publication consent. The post stays in the artist’s collection and is not shown as public.",
    ],
  },
  {
    heading: "Disconnect inside ROB",
    body: [
      "A signed-in artist can disconnect Instagram. ROB then removes the access token, caption, hashtags, cached media addresses, and publication consent.",
      "The connection and post identifier can remain with a disconnected status. They are kept so the post is not shown as public and is not treated as a new publication on a later sync. No scheduled deletion and no fixed retention period remove them.",
    ],
  },
  {
    heading: "Meta data deletion",
    body: [
      "Removing ROB in Instagram or Facebook settings can send a deauthorize notice. That notice runs the same disconnect and can leave the connection record and post identifier.",
      "A signed Meta data-deletion request is separate. It deletes the Instagram data ROB received from Meta: the connection, username, token, posts, post ids, and permalinks. It does not delete the ROB account.",
      "ROB marks that request complete only after the deletion succeeds. If the deletion fails, the request stays received. The status record keeps a confirmation code and the Instagram user id. The public status text does not show the user id.",
      "The callback on the production site is not switched with this page. Until that separate release, use the email above. The current test callback registered with Meta stays as it is.",
    ],
  },
  {
    heading: "데이터 삭제 안내",
    body: [
      "Instagram 데이터 삭제와 ROB 계정 전체 삭제는 다른 요청입니다. ROB 계정에 등록된 이메일로 contactnoaslab@gmail.com 에 어느 쪽인지 적어 보내 주세요.",
      "계정 전체를 스스로 지우는 버튼은 없습니다. 이메일 요청은 사람이 처리합니다. 이 페이지는 사서함 수신 시험을 마쳤다고 말하지 않습니다.",
      "로그인 상태에서 게시물 하나의 공개를 철회하면 Instagram 연결은 유지되고, 그 게시물의 공개 동의만 지워집니다. 게시물은 수집 목록에 남으며 공개되지 않습니다.",
      "서비스 안에서 Instagram 연결을 해제하면 액세스 토큰, 캡션, 해시태그, 캐시된 미디어 주소, 공개 동의가 삭제됩니다. 연결 기록과 게시물 식별자는 연결 해제 상태로 남을 수 있습니다. 공개 화면에서 빼고, 이후 동기화에서 새 공개로 다루지 않기 위한 보관입니다. 예약 삭제나 고정된 보관 기간은 없습니다.",
      "Instagram 또는 Facebook 설정에서 ROB를 제거하면 deauthorize 통지가 같은 연결 해제를 실행할 수 있습니다. 그 경우에도 연결 기록과 게시물 식별자는 남을 수 있습니다.",
      "Meta의 서명된 데이터 삭제 요청은 이와 다릅니다. Meta에서 받은 Instagram 데이터, 즉 연결, 사용자 이름, 토큰, 게시물, 게시물 아이디, 퍼머링크를 지웁니다. ROB 계정은 지우지 않습니다.",
      "그 삭제가 성공한 뒤에만 완료로 표시합니다. 실패하면 접수 상태로 남습니다. 상태 기록에는 확인 코드와 Instagram 사용자 아이디가 남고, 공개 상태 문구에는 사용자 아이디를 보여 주지 않습니다.",
      "이 안내를 공개하면서 운영 콜백 주소는 바꾸지 않습니다. 그 전환 전까지는 위 이메일을 사용합니다. Meta에 등록된 현재 테스트 콜백은 유지합니다.",
    ],
  },
];
