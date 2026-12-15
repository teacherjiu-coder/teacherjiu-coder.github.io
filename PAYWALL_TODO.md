# 유료화(구독 결제) 남은 일

`feature/paywall` 브랜치에 구독 결제가 **꺼진 상태로** 들어 있습니다.
"유료화로 업데이트해"라고 할 때 아래 순서대로 진행하면 됩니다.

- 코드에서 고칠 파일은 **`paywall-config.js` 하나**입니다.
- 스위치(`PAYWALL_ENABLED`)가 `false`인 동안은 앱 동작이 예전과 같습니다
  (iOS 전 회차 무료, 안드로이드·웹은 코드 입력).
- 스위치를 켜도 **웹(GitHub Pages)은 예전 방식 그대로**입니다. iOS·안드로이드 앱에서만 결제가 켜집니다.

## 정해진 것

| 상품 | 가격 | 비고 |
|---|---|---|
| 월 구독 | 5,000원 / 매월 자동 결제 | |
| 연간 구독 | 25,000원 / 1년마다 자동 결제 | 결제 화면에서 처음 선택돼 있음 · "58% 할인" 배지 |

- 구독 하나로 **1급·2급 전부** 열립니다(급수별로 나누지 않음).
- 가격은 코드에 없습니다. **스토어에 입력한 값**이 결제 화면에 그대로 나오고, 할인율 배지도 그 값으로 계산합니다.
- 스토어 수수료(15~30%)와 부가세는 위 가격에서 빠집니다.
- **기존 iOS 사용자는 스위치를 켜도 전 회차 무료 유지** — 기준일은 `IOS_FREE_IF_FIRST_RUN_BEFORE`(4번에서 입력).
- 랜덤 풀이는 구독 필요, 코드(JW1116)로 해제한 안드로이드 사용자는 유지, 안드로이드 `launchMode`는 `singleTop`.
- 결제 화면의 구매 복원 링크·자동 결제 문구·약관 링크는 **심사 필수라 지우면 안 됩니다.**

---

## 0. 미리 해둘 수 있는 것 (가입·계약 — 승인에 며칠 걸릴 수 있음)

| 할 일 | 어디서 |
|---|---|
| RevenueCat 가입, 프로젝트 만들기 | https://app.revenuecat.com/signup |
| 애플 **유료 앱 계약** 동의 + 세금·은행 정보 입력 | https://appstoreconnect.apple.com → 비즈니스(계약, 세금 및 금융 거래) |
| 구글 **판매자 계정(결제 프로필)** 만들기 | https://play.google.com/console → 설정 → 결제 프로필 |

애플 유료 앱 계약과 구글 결제 프로필이 "활성" 상태가 아니면 구독 상품을 팔 수 없습니다.

## 1. 정해야 할 것 (선생님 결정)

1. **무료 범위** — 기본은 유형별 1회차(`FREE_ROUNDS`). 바꾸려면 설정 파일에서.
2. **웹** — 지금은 코드 방식 유지. 웹도 바꿀지 정해야 합니다.

## 2. 스토어에 구독 상품 만들기

상품 ID는 한 번 만들면 못 바꿉니다. 예: `comhwal_pro_monthly`, `comhwal_pro_yearly`

### iOS (App Store Connect)
1. 앱 → **구독** → 구독 그룹 1개 생성(예: "전 회차 이용권")
2. 그룹 안에 구독 2개 생성: 기간 **1개월(5,000원) / 1년(25,000원)**, 표시 이름·설명(한국어)
   - 같은 구독 그룹에 넣어야 사용자가 월↔연간을 바꿀 수 있고 중복 결제가 안 됩니다
3. 각 구독에 **심사용 스크린샷**(결제 화면 캡처)과 심사 메모 입력
4. 앱 정보의 **개인정보 처리방침 URL** 확인, 앱 설명 맨 아래에 이용약관 링크 추가
   - 이용약관: `https://teacherjiu-coder.github.io/terms.html`

### 안드로이드 (Play Console)
1. 결제 라이브러리가 들어간 빌드를 먼저 **내부 테스트 트랙**에 올려야 구독 메뉴가 열립니다(7번에서 만든 AAB).
2. 수익 창출 → 제품 → **정기 결제** → 구독 2개 생성
3. 각 구독에 **기본 요금제 1개**(자동 갱신, 결제 주기 1개월 / 1년)와 가격(5,000원 / 25,000원) 입력 후 활성화

## 3. RevenueCat 설정

1. 프로젝트에 앱 2개 추가
   - iOS: 번들 ID `com.teacherjiu.comhwal` + App Store Connect의 인앱 결제 키(.p8)
   - 안드로이드: 패키지 `com.teacherjiu.comhwal` + Play 서비스 계정 JSON
2. **Products**: 스토어 상품 4개(iOS 2 + 안드로이드 2) 가져오기
3. **Entitlements**: 이름 **`pro`** 하나 만들고 상품 4개 모두 연결
4. **Offerings**: 기본(Default) Offering 하나에 패키지 2개
   - `$rc_monthly`(월 구독), `$rc_annual`(연간 구독) — 각 패키지에 iOS·안드로이드 상품 연결
   - 이 Offering을 **Current**로 지정
5. **API keys**: iOS 공개 키(`appl_...`), 안드로이드 공개 키(`goog_...`) 복사

## 4. 코드 설정 (`paywall-config.js`)

```js
PAYWALL_ENABLED: true,
REVENUECAT_API_KEY_IOS: "appl_...",
REVENUECAT_API_KEY_ANDROID: "goog_...",
PRODUCT_IDS: {
  monthly: "comhwal_pro_monthly",
  annual: "comhwal_pro_yearly",
},
```

- iOS와 안드로이드의 상품 ID가 다르면 `PRODUCT_IDS`를 **비워 두세요**. 그러면 Offering의 패키지 종류(월간·연간)로 찾습니다.
- **`IOS_FREE_IF_FIRST_RUN_BEFORE`에 유료화 버전 출시일을 꼭 넣으세요.** 예: `"2027-03-01"`
  - 이 날짜(한국 시간 0시) 이전에 처음 실행한 iOS 사용자는 구독 없이 전 회차를 계속 씁니다.
  - 첫 실행 기록 기능이 들어가기 전부터 쓰던 iOS 사용자(업데이트로 넘어온 사람)는 날짜와 상관없이 항상 유지됩니다.
  - 앱을 지웠다 다시 깔면 기록이 사라져 새 사용자로 취급됩니다.
- 나머지 값(`KEEP_CODE_UNLOCK`, `FREE_RANDOM_MODE`, `FREE_ROUNDS`)도 여기서 바꿉니다.
- 처음 선택돼 있는 상품은 `DEFAULT_PLAN`(연간), 할인 배지가 붙는 상품은 `BEST_PLAN`(연간)입니다.

## 5. 약관·개인정보처리방침

- `terms.html`(새로 만든 초안)과 `privacy.html`(구독 결제 항목 추가)을 읽어 보고 고칠 곳을 고칩니다.
- 두 파일의 날짜 `(유료화 적용일로 수정)`을 실제 날짜로 바꿉니다.
- main에 병합해 푸시하면 웹에 게시됩니다. **스토어 심사 전에 두 주소가 열려야 합니다.**

## 6. main에 합치기 + 버전 올리기

```bash
cd "/Users/jiwoo/Desktop/업무/7.cursor/teacherjiu-app"
```

```bash
git checkout main
```

```bash
git pull origin main
```

```bash
git merge origin/feature/paywall
```

- 버전: `android/app/build.gradle`의 `versionCode`·`versionName`, Xcode의 Version·Build를 올립니다.
- 패치노트(`index.html`)에 한 줄 추가.

## 7. 빌드

```bash
npm install
```

```bash
npm run cap:sync
```

- **iOS**: `npx cap open ios` → App 타깃 → Signing & Capabilities → **+ Capability → In-App Purchase** 추가 → Archive → 업로드
- **안드로이드**: `npx cap open android` → Generate Signed App Bundle → AAB

## 8. 테스트 (실제 돈이 나가지 않는 방법)

- iOS: App Store Connect → 사용자 및 액세스 → **Sandbox 테스터** 계정으로 TestFlight 빌드에서 결제
- 안드로이드: Play Console → 설정 → **라이선스 테스트**에 구글 계정 추가 → 내부 테스트 빌드에서 결제

확인 목록:
- [ ] 2회차 이상·AI 20제·집중공략·랜덤 풀이를 누르면 결제 화면이 뜬다
- [ ] 월 구독·연간 구독이 스토어 가격으로 보이고 연간에 할인율 배지가 붙는다
- [ ] 결제하면 전 회차가 열리고, 앱을 껐다 켜도 열려 있다
- [ ] 앱 삭제 후 재설치 → [구매 복원]으로 다시 열린다
- [ ] 구독 해지 후 기간이 끝나면 다시 잠긴다 (샌드박스는 1개월이 몇 분, 1년이 1시간 정도로 줄어듭니다)
- [ ] 코드 입력 버튼이 앱에서 보이지 않는다
- [ ] 예전 버전에서 업데이트한 iPhone은 구독 없이 전 회차가 열려 있다
- [ ] 새로 설치한 iPhone은 2회차부터 잠겨 있다
- [ ] 비행기 모드에서도 구독자는 풀 수 있다

## 9. 스토어 제출

### iOS
- 새 앱 버전을 제출할 때 **구독 상품 2개를 같이 선택해서** 심사에 올립니다(첫 구독은 앱 버전과 함께 심사).
- 앱 개인정보(App Privacy)에 **구매 내역** 항목 추가.
- 심사 메모에 "구독 없이 각 유형 1회차 무료, 결제 화면은 2회차를 누르면 열림"이라고 적어 줍니다.

### 안드로이드
- 데이터 보안 양식에 **구매 내역** 추가.
- 프로덕션 출시.

---

## 참고

- **결제 화면 미리보기**(실제 결제 없음, 내 컴퓨터에서만 동작):
  `python3 -m http.server 8000` 실행 후 `http://localhost:8000/?paywall=preview`
  - `&platform=android` — 안드로이드용 안내 문구
  - `&subscribed=1` — 구독 중인 상태로 시작
  - `&open=0` — 결제 화면을 자동으로 열지 않음(잠긴 회차를 직접 눌러 보기)
  - `&legacy=1` — 기존 iOS 사용자(무료 유지) 상태로 시작
- **RevenueCat 버전**: `@revenuecat/purchases-capacitor` 11.3.x 를 씁니다. 12 이상은 Capacitor 8이 필요합니다.
  Capacitor를 8로 올리기 전에는 이 플러그인을 12 이상으로 올리지 마세요.
- **구독 상태 확인 시점**: 앱 시작, 앱으로 돌아올 때, 결제·복원 직후. 그 사이에는 마지막으로 확인한 값을 씁니다(오프라인에서도 동작).
- **안드로이드 `launchMode`** 를 `singleTop`으로 바꿨습니다. 결제 중 은행 앱 인증을 다녀와도 결제가 취소되지 않게 하는 RevenueCat 권장 설정입니다.
- 관련 파일: `paywall-config.js`(설정) · `paywall.js`(결제 화면·구독 상태) · `pro-access.js`(잠금 판단) · `native/main.js`(스토어 연결) · `app.js`(잠긴 회차 → 결제 화면)
