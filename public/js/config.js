// 사이트 설정 — 여기만 고치면 이름·후원 정보가 바뀝니다.
export const SITE = {
  name: "한판 오락실",
  // 온라인 대전 서버(Cloudflare Worker) 주소. 같은 곳에서 함께 돌리면 비워 둔다.
  // 예: "https://hanpan-arcade.내계정.workers.dev"
  server: "https://hanpan-arcade.hjsy.workers.dev",
  donate: {
    // 후원하기 버튼을 보일지. 준비되면 true 로 바꾼다.
    show: false,
    // 카카오페이 송금 링크 (카카오페이 앱 > 송금 > 내 송금코드 > 링크 복사). 비워 두면 표시 안 함.
    kakaopay: "",
    // 토스 송금 링크 (toss.me/아이디 등). 비워 두면 표시 안 함.
    toss: "",
    // 계좌 안내 문구. 예: "○○은행 123-456-789012 (예금주 홍길동)". 비워 두면 표시 안 함.
    bank: "",
  },
};

// 게임 목록. ready:false 는 "준비 중" 카드로만 보인다.
export const GAMES = [
  { id: "kart", kind: "rt", name: "골목 카트", tag: "1~4명 · 3D · 레이싱", desc: "옥상 트랙을 세 바퀴! 드리프트 부스트와 종이 로켓으로 뒤집는 골목 카트 경주.", ready: true },
  { id: "teqball", kind: "rt", name: "테크볼", tag: "1~2명 · 3D · 1대1", desc: "휘어진 탁자 위로 축구공을 발·무릎·가슴·머리로! 띄우고 띄워서 시저스킥.", ready: true },
  { id: "rally", kind: "rt", name: "노을 옥상 라켓", tag: "1~2명 · 3D · 1대1", desc: "해질녘 옥상 코트에서 벌이는 3D 라켓 한판. 타이밍 맞춰 '딱 좋아!' 한 방.", ready: true },
  { id: "volley", kind: "rt", name: "통통 배구", tag: "2~4명 · 1대1 / 2대2", desc: "동네 친구들의 통통 튀는 한판 배구. 강타와 슬라이딩으로 랠리를 이어 가요.", ready: true },
  { id: "bomb", kind: "rt", name: "폭탄 미로", tag: "2~4명", desc: "폭탄으로 상자를 부수고 끝까지 살아남는 사람이 승리.", ready: true },
  { id: "land", kind: "rt", name: "땅따먹기", tag: "2~4명", desc: "선을 그어 내 땅을 넓히고, 상대 선을 밟아 끊어라.", ready: true },
  { id: "soccer", kind: "rt", name: "골목 축구", tag: "2~4명 · 1대1 / 2대2", desc: "위에서 내려다보는 미니 축구. 몸으로 밀고 뻥 차서 골!", ready: true },
  { id: "cannon", kind: "turn", name: "쾅쾅 포격전", tag: "2~4명 · 번갈아 쏘기", desc: "각도와 힘, 바람을 읽고 포탄을 날려요. 땅이 파이는 포격 대결.", ready: true },
  { id: "sling", kind: "turn", name: "새총 무너뜨리기", tag: "1~4명 · 번갈아 쏘기", desc: "새총으로 몸을 날려 성을 무너뜨리고 도깨비를 잡아요.", ready: true },
  { id: "baseball", kind: "turn", name: "동네 야구", tag: "1~2명 · 3·6·9회", desc: "구종을 섞어 던지고, 타이밍 맞춰 홈런! 1대1로 번갈아 던지고 치는 야구.", ready: true },
  { id: "bowling", kind: "turn", name: "동네 볼링", tag: "1~4명 · 번갈아 굴리기", desc: "공을 굴려 핀 열 개를 와르르! 스트라이크·스페어 점수까지 진짜 볼링처럼.", ready: true },
  { id: "dodge", kind: "rt", name: "동네 피구", tag: "2~4명 · 1대1 / 2대2", desc: "공을 던져 맞히고, 날아오는 공은 잡아서 되갚기!", ready: true },
  { id: "pool", kind: "turn", name: "미니 당구", tag: "1~4명 · 번갈아 치기", desc: "흰 공을 끌어 쳐서 색 공을 구멍에 쏙. 넣으면 한 번 더!", ready: true },
  { id: "yut", kind: "turn", name: "윷놀이", tag: "2~4명 · 번갈아 던지기", desc: "도·개·걸·윷·모! 잡고 업고 지름길로, 말을 먼저 다 내보내면 승리.", ready: true },
  { id: "alkkagi", kind: "turn", name: "알까기", tag: "2~4명 · 번갈아 튕기기", desc: "내 알을 튕겨 상대 알을 판 밖으로! 온라인에서도 끊김 없는 차례제.", ready: true },
  { id: "blocks", kind: "rt", name: "블록 대전", tag: "2~4명", desc: "네 칸 블록 7가지로 줄을 지워 상대에게 방해 줄을 보내는 낙하 블록 대결. 고스트·보관·T스핀까지.", ready: true },
  { id: "chain", kind: "rt", name: "연쇄 팡", tag: "2~4명", desc: "같은 색 넷을 이어 터뜨리고, 연쇄로 상대를 몰아붙이기.", ready: true },
];
