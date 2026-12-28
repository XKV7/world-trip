# 지구 한바퀴

주사위 세 개로 세계 84칸을 도는 2~4인용 3D 보드게임. 한 기기에서 돌아가며 하거나, 친구에게 링크를 보내 온라인으로 최대 4명이 함께 한다. 빈자리는 AI가 채운다.

## 실행

[Node.js](https://nodejs.org) 22 이상이 필요하다.

```bash
npm install
```

```bash
npm run dev
```

터미널에 나온 주소(보통 `http://localhost:5173`)를 브라우저로 연다. 이 상태로 한 기기 모드가 모두 된다. 온라인은 아래 "온라인 켜기"를 하면 열린다.

주소 뒤에 `?debug`를 붙이면 FPS, 드로우콜, 삼각형 수가 나온다. 화면 품질(상·중·하)은 메뉴에서 바꾼다. "자동"이면 느릴 때 스스로 내린다.

## 온라인 켜기 (처음 한 번)

1. [Firebase 콘솔](https://console.firebase.google.com)에서 **프로젝트 추가**를 누르고 이름을 정한다. 요금제는 무료(Spark) 그대로 둔다.
2. **Authentication → 시작하기 → 로그인 방법**에서 **익명**을 켠다. 켜지 않으면 온라인에서 "익명 로그인을 켜야 한다"고 나온다.
3. **Realtime Database → 데이터베이스 만들기**를 누른다. 위치는 가까운 곳(싱가포르)을 고르고 **잠금 모드**로 시작한다. Firestore가 아니라 Realtime Database다.
4. **프로젝트 설정(톱니바퀴) → 일반 → 내 앱**에서 웹 아이콘 `</>`을 눌러 앱을 등록한다. `firebaseConfig` 값이 나온다. `databaseURL`이 보이지 않으면 Realtime Database 화면 위쪽의 `https://…` 주소를 쓴다.
5. `.env.example`을 `.env.local`로 복사하고 값을 채운다.

   | `.env.local` | firebaseConfig |
   |---|---|
   | `VITE_FB_API_KEY` | `apiKey` |
   | `VITE_FB_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FB_DATABASE_URL` | `databaseURL` |
   | `VITE_FB_PROJECT_ID` | `projectId` |
   | `VITE_FB_APP_ID` | `appId` |

   이 값들은 공개돼도 되는 값이다. 접근은 보안 규칙이 막는다.
6. 보안 규칙을 올린다. **이걸 하지 않으면 방을 만들 수 없다.** 명령을 하나씩 실행하고, `프로젝트ID`는 4번에서 본 `projectId`로 바꾼다.

   ```bash
   npx firebase-tools@16 login
   ```

   ```bash
   npx firebase-tools@16 deploy --only database --project 프로젝트ID
   ```

7. `npm run dev`를 껐다 켜면 "온라인으로 하기"가 눌린다.

`database.rules.json`을 고쳤을 때만 6번의 두 번째 명령을 다시 실행한다.

## 인터넷에 올리기

직접 올릴 때:

```bash
npm run build
```

```bash
npx firebase-tools@16 deploy --only hosting --project 프로젝트ID
```

끝나면 나오는 `https://프로젝트ID.web.app`이 친구에게 보낼 주소다.

### 자동 배포 (GitHub Actions)

`main`에 합치면 검사를 모두 통과한 뒤 Hosting에 올라간다. PR에서는 검사만 한다. Secrets가 없으면 배포만 건너뛴다. 보안 규칙은 자동으로 올리지 않는다.

1. **서비스 계정 키 만들기**: [Google Cloud 콘솔의 서비스 계정](https://console.cloud.google.com/iam-admin/serviceaccounts)에서 같은 프로젝트를 고르고 **서비스 계정 만들기**를 누른다. 역할은 **Firebase 호스팅 관리자**와 **API 키 뷰어**를 준다. 만든 계정의 **키 → 키 추가 → JSON**으로 파일을 받는다.
2. GitHub 저장소의 **Settings → Secrets and variables → Actions → New repository secret**에서 아래 6개를 넣는다.

   | 이름 | 값 |
   |---|---|
   | `FIREBASE_SERVICE_ACCOUNT` | 받은 JSON 파일의 내용 전체 |
   | `VITE_FB_API_KEY` | `.env.local`과 같은 값 |
   | `VITE_FB_AUTH_DOMAIN` | 〃 |
   | `VITE_FB_DATABASE_URL` | 〃 |
   | `VITE_FB_PROJECT_ID` | 〃 |
   | `VITE_FB_APP_ID` | 〃 |

3. 받은 JSON 파일은 지운다. **이 키는 비밀이다. 저장소에 넣거나 남에게 보내지 않는다.**

## 검사

| 명령 | 내용 | 필요한 것 |
|---|---|---|
| `npm run typecheck` | 타입 검사 | |
| `npm test` | 규칙 엔진, 주사위, AI | |
| `npx vite build && npm run e2e` | 브라우저로 한 판 끝까지, 이어하기, 꾸미기 | 처음 한 번 `npx playwright install chromium` |
| `npm run test:rules` | 보안 규칙 | Java 25 이상 |
| `npm run e2e:online` | 브라우저 2개와 4개로 온라인 | Java 25 이상 |
| `npm run balance` | 자리·증강 밸런스 측정 | |
| `npm run ai-match` | 어려움 대 보통 300판 | |

아래 두 온라인 검사는 내 컴퓨터의 Firebase Emulator를 쓰며 실제 프로젝트에는 닿지 않는다. 둘을 동시에 실행하면 포트가 겹친다.

## 폴더

| 폴더 | 하는 일 |
|---|---|
| `src/engine` | 규칙. 화면과 네트워크를 모르고, 같은 입력이면 항상 같은 결과 |
| `src/data` | 도시, 증강, 카드, 밸런스 숫자, 외형 목록 |
| `src/ai` | AI 세 단계 |
| `src/net` | 한 기기 / 온라인 연결 (같은 인터페이스) |
| `src/view` | 3D |
| `src/ui` | 화면과 버튼 |

직접 정한 것은 [docs/DECISIONS.md](docs/DECISIONS.md), 밸런스 측정은 [docs/BALANCE.md](docs/BALANCE.md), 진행 상황은 [docs/PROGRESS.md](docs/PROGRESS.md)에 있다.

## 알아 둘 한계

- 서버 코드 없이 참가자의 브라우저가 주사위를 계산한다. 보안 규칙은 남의 차례에 쓰는 것을 막지만, 개발자 도구를 쓰는 사람이 자기 차례에 속이는 것까지는 막지 못한다. 아는 사람끼리 하는 게임이다.
- 방은 만든 지 24시간이 지나면 만료된다.
