# 유료화(구독 결제) 진행표

`feature/paywall` 브랜치에 구독 결제가 **꺼진 상태로** 들어 있습니다.
스토어에 복붙할 값·심사 문구·스크린샷 목록은 **`PAYWALL_STORE_COPY.md`** 에 따로 있습니다.

- 날짜를 따로 잡지 않고 **준비되는 대로 바로 유료 전환**합니다. 사전 안내 버전은 내지 않습니다.
- 스위치(`PAYWALL_ENABLED`)가 `false`인 동안은 앱 동작이 예전과 같습니다
  (iOS 전 회차 무료, 안드로이드·웹은 코드 입력).
- **main 병합과 스토어 심사 제출은 직전에 선생님 OK를 받습니다.** 테스트 빌드에서 스위치를 켜는 것은 OK 받았습니다.

## 정해진 것

| 항목 | 내용 |
|---|---|
| 상품 | 1개월 구독 4,900원(매월 자동 결제) · 3개월 구독 9,900원(3개월마다 자동 결제). 1년권 없음 |
| 범위 | 구독 하나로 1급·2급 전부 |
| 결제 화면 | 처음 선택은 3개월, 3개월에 "32% 할인" 배지와 "월 3,300원꼴"(둘 다 스토어 가격으로 계산, 소수점 버림) |
| 무료 범위 | 상시·정기 각 1회차 (`FREE_ROUNDS`) |
| 구독 필요 | 2회차 이상, 랜덤 풀이, 과목별 집중공략, AI 기초 20제 |
| 기존 사용자 | **예외 없음.** 예전부터 쓰던 iOS 사용자도, 코드(JW1116)로 해제한 사용자도 구독해야 열립니다 |
| 코드 JW1116 | 스위치를 켜면 **앱·웹 모두** 통하지 않습니다 |
| 웹 | 결제 수단이 없어 무료 회차만. 잠긴 회차를 누르면 앱 설치 안내가 뜹니다 |
| 전환 안내 | 유료 버전을 처음 열 때 "컴활 앱이 구독제로 바뀌었어요" 팝업 한 번(구독 중이면 안 뜸). 날짜는 `PAID_NOTICE_DATE`, 출시 직전에 입력 |
| 앱 안 외부 구매 요소 | 스마트스토어 링크·강의 구매 카드·코드 입력은 앱에서 보이지 않음(웹 전용) |
| 구글 상품 구조 | 구독 1개 + 기본 요금제 2개 |

- 가격은 코드에 없습니다. 스토어에 입력한 값이 결제 화면에 그대로 나옵니다.
- 결제 화면의 구매 복원 링크·자동 결제 문구·약관 링크는 **심사 필수라 지우면 안 됩니다.**

## 지금 상태

### 끝난 것 (코드)
- [x] RevenueCat 11.3.3 연결, 구독 상태 확인(앱 시작·앱 복귀·결제 직후), 오프라인 캐시
- [x] 결제 화면: 스토어 가격 표시, 할인 배지, 자동 갱신·해지 안내, 구매 복원, 이용약관·개인정보처리방침 링크
- [x] 유료 전환 안내 팝업(첫 실행 1회, 가격은 스토어 값) · 잠긴 회차를 눌렀을 때의 안내 문구
- [x] 설정 화면: 구독 상태, 구독하기, 구독 관리, 구매 복원(작은 링크)
- [x] 기존 사용자 예외 제거, 유료 방식에서 코드 차단(앱·웹), 웹의 앱 설치 안내
- [x] RevenueCat 키를 저장소에 올리지 않는 구조 (`paywall-keys.local.json`)
- [x] 이용약관 초안(`terms.html`), 개인정보처리방침 구독 항목(`privacy.html`)
- [x] 안드로이드 버전 `1.2.0` — 내부 테스트에 올린 빌드는 8, 다음 테스트 빌드는 9
- [x] 가짜 스토어로 자동 검증 통과

### 남은 것 (순서대로)
- [x] 1. 안드로이드 빌드를 내부 테스트에 올려 구독 메뉴 열기 — 1.2.0 (8) 내부 테스트 출시 완료
- [x] 2. 스토어 구독 상품 등록 — 애플 `comhwal_pro_monthly` ₩4,900 · `comhwal_pro_3month` ₩9,900 / 구글 `comhwal_pro`의 `monthly` ₩4,900 · `three-month` ₩9,900 활성
- [ ] 3. **RevenueCat 상품·권한·오퍼링 연결** — 선생님 (대시보드) ← 지금 여기
- [ ] 4. 키를 맥에 넣기 — 선생님 (채팅에 붙여넣지 않음)
- [ ] 5. 테스트 빌드에서만 스위치 켜고 샌드박스 테스트(월·연 구매, 복원, 만료 후 잠금) — 맥·기기
- [ ] 6. 약관 날짜 확정
- [ ] 7. main 병합 + 버전 확정 — **직전에 OK**
- [ ] 8. 스토어 심사 제출 — **직전에 OK**

계약·세금(애플 세금 양식 2개, 구글 결제 계좌·15% 프로그램, 1월 초 영문 거주자증명서)은 위 순서와 별개로 끝나 있어야 합니다.
두 계약이 "활성"이 아니면 상품을 만들어도 결제 화면에 상품이 뜨지 않습니다(샌드박스 포함).

실제 스토어 결제는 아직 한 번도 돌려 보지 못했습니다(상품·키가 없어서). 5번에서 처음 확인합니다.

---

## 1. 안드로이드 내부 테스트 빌드 (구독 메뉴 열기)

Play Console은 결제 라이브러리가 들어간 빌드가 올라와 있어야 구독 상품을 만들 수 있습니다.
이 빌드는 **스위치가 꺼져 있어** 동작은 지금 출시 버전과 같고, 내부 테스트 트랙에만 올립니다(일반 사용자에게 나가지 않음).

```bash
cd "/Users/jiwoo/Desktop/업무/7.cursor/teacherjiu-app"
```

```bash
git fetch origin
```

```bash
git checkout feature/paywall
```

```bash
git pull origin feature/paywall
```

```bash
npm install
```

```bash
npm run cap:android
```

- 터미널에 `RevenueCat 키 — iOS: 없음 · 안드로이드: 없음`이 나오는 것은 지금 단계에서 정상입니다.
- Android Studio: Build → **Generate Signed App Bundle / APK** → Android App Bundle → 기존 키스토어 → release → AAB 생성
- Play Console: 테스트 → **내부 테스트** → 새 버전 만들기 → AAB 업로드 → 저장 → 검토 → 출시(내부 테스터에게만)
- 올라가면 수익 창출 → 제품 → **정기 결제** 메뉴에서 상품을 만들 수 있습니다.

## 2. 스토어에 구독 상품 만들기

입력할 값은 전부 **`PAYWALL_STORE_COPY.md` 1·2번**에 복붙용으로 있습니다. 상품 ID는 한 번 만들면 못 바꿉니다.

- **iOS**: 구독 그룹 1개 + 구독 2개(`comhwal_pro_monthly`, `comhwal_pro_3month`). 예전에 만든 `comhwal_pro_yearly`는 남겨 두되 심사에 넣지 않고, RevenueCat에도 연결하지 않습니다(구글의 `yearly` 요금제는 비활성).
- **안드로이드**: 구독 1개(`comhwal_pro`) + 기본 요금제 2개(`monthly`, `three-month`). 1번 빌드가 올라간 뒤에 메뉴가 열립니다.

## 3. RevenueCat 설정 (프로젝트 "지우쌤 컴활 필기")

1. 앱 2개 추가
   - iOS: 번들 ID `com.teacherjiu.comhwal` + App Store Connect 인앱 결제 키(.p8)
   - 안드로이드: 패키지 `com.teacherjiu.comhwal` + Play 서비스 계정 JSON
2. **Products**: 스토어 상품 4개 가져오기
   - iOS `comhwal_pro_monthly`, `comhwal_pro_3month`
   - 안드로이드 `comhwal_pro:monthly`, `comhwal_pro:three-month`
3. **Entitlements**: 이름 **`pro`** 하나, 상품 4개 모두 연결
4. **Offerings**: 기본 Offering 하나에 패키지 2개 — Monthly(`$rc_monthly`), Three Month(`$rc_three_month`). 각 패키지에 iOS·안드로이드 상품을 하나씩 연결하고 **Current**로 지정
5. **API keys**: 공개 SDK 키 2개(iOS `appl_…`, 안드로이드 `goog_…`) — 4번에서 씁니다

앱은 Offering의 패키지 종류(Monthly / Three Month)로 상품을 찾기 때문에 `PRODUCT_IDS`는 비워 둬도 됩니다.

## 4. 키 넣기 (맥에서만, 채팅·저장소에 올리지 않음)

키는 `paywall-config.js`에 적지 않습니다. 빌드하는 맥에 파일 하나를 만들어 두면 빌드할 때 앱 번들에만 들어갑니다.

```bash
cd "/Users/jiwoo/Desktop/업무/7.cursor/teacherjiu-app"
```

```bash
cp paywall-keys.example.json paywall-keys.local.json
```

```bash
open -e paywall-keys.local.json
```

열린 파일에 RevenueCat 공개 SDK 키 2개를 붙여넣고 저장합니다.

- `paywall-keys.local.json`은 git에 올라가지 않습니다(`.gitignore`).
- 빌드할 때 `RevenueCat 키 — iOS: 있음 · 안드로이드: 있음`이 나오면 정상입니다(값은 출력하지 않음).
- `appl_`/`goog_`로 시작하지 않는 키(예: 비밀 키 `sk_`)를 넣으면 빌드가 멈춥니다.
- 스위치가 켜졌는데 키가 없으면 빌드가 멈춥니다(결제할 수 없는 앱이 나가는 것을 막음).

## 5. 샌드박스 테스트 (실제 돈이 나가지 않음)

상품과 RevenueCat 연결이 끝나면 `feature/paywall` 브랜치에서 스위치를 켭니다(main 아님). 맥에서 받아 테스트 빌드를 만듭니다.

- **iOS**: App Store Connect → 사용자 및 액세스 → Sandbox 테스터 계정 생성 → Xcode에서 기기로 실행(또는 TestFlight) → 결제
  - Xcode: App 타깃 → Signing & Capabilities → **+ Capability → In-App Purchase**
  - Xcode의 Version `1.2.0`, Build `8` 이상으로 맞춥니다
- **안드로이드**: Play Console → 설정 → 라이선스 테스트에 구글 계정 추가 → 내부 테스트 빌드에서 결제
  - 새 AAB를 올릴 때마다 `android/app/build.gradle`의 `versionCode`를 1씩 올립니다

확인 목록:
- [ ] 2회차 이상·AI 20제·집중공략·랜덤 풀이를 누르면 결제 화면이 뜬다
- [ ] 유료 버전을 처음 열면 "컴활 앱이 구독제로 바뀌었어요" 팝업이 한 번 뜨고, 가격이 스토어 값으로 보인다
- [ ] 팝업의 [구독하고 전 회차 풀기]는 결제 화면으로, [무료 회차 먼저 풀기]는 닫힌다. 다시 열면 안 뜬다
- [ ] 1개월 ₩4,900 · 3개월 ₩9,900이 스토어 가격으로 보이고 3개월에 "32% 할인"과 "월 3,300원꼴"이 붙는다
- [ ] **1개월 구독 구매** → 전 회차가 열리고, 앱을 껐다 켜도 열려 있다
- [ ] **3개월 구독 구매**(다른 테스터 계정 또는 해지 후) → 같은 결과
- [ ] 앱 삭제 후 재설치 → **[구매 복원]** 으로 다시 열린다 (결제 화면, 설정 화면 둘 다)
- [ ] 구독이 없는 계정에서 [구매 복원] → "복원할 구독 내역이 없어요"
- [ ] 결제 창에서 취소 → 오류 문구 없이 결제 화면에 그대로 있다
- [ ] **해지 후 기간이 끝나면 다시 잠긴다** (샌드박스는 1개월이 약 5분, 3개월이 10~15분으로 줄어듭니다)
- [ ] 예전 버전에서 업데이트한 iPhone도 2회차부터 잠긴다 (예외 없음)
- [ ] 코드로 해제했던 안드로이드 폰도 2회차부터 잠긴다 (예외 없음)
- [ ] 코드 입력 버튼이 앱에서 보이지 않는다
- [ ] 비행기 모드에서도 구독자는 풀 수 있다
- [ ] 이용약관·개인정보처리방침 링크가 열린다

## 6. 약관·개인정보처리방침

- `terms.html`(초안)과 `privacy.html`(구독 결제 항목 추가)을 읽어 보고 고칠 곳을 고칩니다.
- 두 파일의 날짜 `(유료화 적용일로 수정)`을 실제 날짜로 바꿉니다.
- main에 병합해 푸시하면 웹에 게시됩니다. **스토어 심사 전에 두 주소가 열려야 합니다.**

## 7. main 병합 + 버전 확정 (직전에 OK)

```bash
git checkout main
```

```bash
git pull origin main
```

```bash
git merge origin/feature/paywall
```

- **main에 올라가는 순간 웹은 바로 유료 방식이 됩니다**(코드 차단, 무료 회차만). 앱은 심사를 통과해 업데이트된 뒤부터입니다.
  웹과 앱의 전환 시점을 맞추려면 앱 심사 통과 직전에 병합합니다. 단, 약관 주소는 심사 전에 열려 있어야 하므로 약관 파일만 먼저 main에 올리는 방법을 씁니다.
- 버전: `android/app/build.gradle`의 `versionCode`·`versionName`, Xcode의 Version·Build
- 패치노트(`index.html`)에 한 줄 추가

```bash
npm install
```

```bash
npm run cap:sync
```

- **iOS**: `npx cap open ios` → Archive → 업로드
- **안드로이드**: `npx cap open android` → Generate Signed App Bundle → AAB

## 8. 스토어 심사 제출 (직전에 OK)

심사 메모·앱 설명 추가 문구·스크린샷 목록·개인정보 항목은 `PAYWALL_STORE_COPY.md` 3~5번, 7번.

- **iOS**: 새 앱 버전을 제출할 때 **구독 상품 2개를 같이 선택해서** 심사에 올립니다(첫 구독은 앱 버전과 함께 심사).
- **안드로이드**: 프로덕션 출시.

---

## 알아둘 점

- **스위치는 앱 안에 들어 있습니다.** 유료 전환은 "유료 버전으로 업데이트한 사람"부터 적용됩니다.
  업데이트하지 않은 사람은 예전 버전 그대로(iOS는 전 회차 무료) 계속 쓸 수 있습니다.
- `PAID_NOTICE_DATE`는 전환 안내 팝업 첫 줄에 들어가는 날짜입니다. 비워 두면 날짜 없이 "이제 전 회차 문제풀이는…"으로 나옵니다.
- 앱은 첫 실행 날짜와 "예전부터 쓰던 사용자인지"를 기록만 합니다(`comhwal_first_run_at`, `comhwal_existing_user`). 잠금 판단에는 쓰지 않습니다.

## 참고

- **유료 전환 미리보기**(가짜 스토어, 실제 결제 없음, 내 컴퓨터에서만 동작):
  터미널에서 `npm run preview:paywall` → 크롬에 휴대폰 크기 화면과 보는 순서가 열립니다. 끝낼 때는 Ctrl + C.
  유료 스위치와 저장소 파일은 바뀌지 않고, 미리보기 화면 안에서만 유료 방식으로 동작합니다.
- 주소로 직접 열기: `http://localhost:8000/?paywall=preview`
  - `&platform=android` — 안드로이드용 안내 문구
  - `&intro=1` — 유료 전환 안내 팝업 보기 (`&date=2027-03-01`로 날짜 넣기)
  - `&subscribed=1` — 구독 중인 상태로 시작
  - `&open=0` — 결제 화면을 자동으로 열지 않음(잠긴 회차를 직접 눌러 보기)
- **RevenueCat 버전**: `@revenuecat/purchases-capacitor` 11.3.x 를 씁니다. 12 이상은 Capacitor 8이 필요합니다.
- **안드로이드 `launchMode`** 는 `singleTop`입니다. 결제 중 은행 앱 인증을 다녀와도 결제가 취소되지 않게 하는 RevenueCat 권장 설정입니다.
- 관련 파일: `paywall-config.js`(설정) · `paywall.js`(결제 화면·구독 상태) · `pro-access.js`(잠금 판단) · `native/main.js`(스토어 연결) · `scripts/build-native.mjs`(키 넣기) · `app.js`(잠긴 회차 → 결제 화면)
