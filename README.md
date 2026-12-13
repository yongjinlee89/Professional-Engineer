# 건설기계기술사 귀공부

모르는 용어만 골라서, 10~20분짜리 음성 강의로 들려주는 공부용 웹앱입니다. 폰·PC 브라우저에서 모두 동작하고, 서버 없이 GitHub Pages로 배포합니다.

## 기능
- **진단**: 용어 카드를 보고 `몰라요 / 애매해요 / 알아요` 판정 (PC는 키보드 1·2·3, 스페이스=정의 보기)
- **글에서 용어 찾기**: 기출문제·교재 문장을 붙여넣으면 들어 있는 용어만 골라 진단
- **듣기**: 10·15·20분을 고르면 모르는 용어(몰라요 먼저, 덜 들은 순서)로 강의를 만들어 브라우저 음성(TTS)으로 읽어줌. 시간이 남으면 복습 라운드 반복
- **용어집**: 검색·필터, 용어별 듣기, **내 용어 추가**(교재에 있는 용어를 직접 넣으면 강의에 포함)
- **고품질 음성(ElevenLabs)**: 설정에서 본인 API 키를 넣으면 AI 목소리로 읽어줌. 생성된 음성은 기기(IndexedDB)에 저장돼 같은 문장은 다시 과금되지 않음. 실패하면 자동으로 기본 음성으로 이어서 재생
- **설정**: 목소리·속도(기본 1.15배), 학습 기록 내보내기/가져오기(폰↔PC 이동)
- PWA: 홈 화면에 추가, 오프라인 사용

학습 기록은 각 기기 브라우저(localStorage)에만 저장됩니다.

## 파일 구조
```
index.html            화면
css/style.css         스타일
js/app.js             진단·강의 생성·음성 재생 로직
data/terms-*.js       기본 용어 데이터 (분야별)
sw.js                 오프라인 캐시 (파일 수정 후 VERSION 올리기)
manifest.webmanifest  홈 화면 설치 정보
```

## 용어 추가 (데이터 파일)
`data/terms-*.js` 에 아래 형식으로 추가합니다. 새 파일을 만들면 `index.html` 의 `<script>` 와 `sw.js` 의 `FILES` 에도 추가하세요.
```js
{ id: "a-unique-id", cat: "분야", term: "용어", aliases: ["다른 이름"],
  def: "정의 한두 문장", body: "읽어줄 자세한 설명", points: ["핵심1", "핵심2"], exam: "출제 경향" }
```

## GitHub Pages 배포
1. GitHub에서 새 저장소 생성 (예: `cem-pe-audio`)
2. 이 폴더에서
   ```
   git remote add origin https://github.com/<아이디>/cem-pe-audio.git
   git push -u origin main
   ```
3. 저장소 **Settings → Pages → Build and deployment → Source: Deploy from a branch → main / (root)** 저장
4. 1~2분 뒤 `https://<아이디>.github.io/cem-pe-audio/` 접속

## 로컬 실행
```
npx serve .
```
또는 `index.html` 을 더블클릭해도 동작합니다(오프라인 캐시만 빠짐).

## ElevenLabs 사용
1. elevenlabs.io 가입 → Developers → API Keys 에서 키 발급 (권한: Text to Speech, Voices 읽기, User 읽기)
2. 앱 **설정 → 고품질 음성** 에 키 입력 → `불러오기`로 목소리 선택 (또는 보이스 라이브러리의 한국어 Voice ID 직접 입력) → `ElevenLabs 음성 사용` 체크
3. 비용: 15분 강의 ≈ 7천 자. Multilingual v2는 1자=1크레딧, Flash v2.5는 0.5크레딧. 무료 플랜은 월 1만 크레딧이라 유료 플랜(Starter 이상)을 권장
4. API 키는 각 기기 브라우저에만 저장되며 저장소·내보내기 파일에 포함되지 않습니다. 공용 PC에서는 쓰지 마세요.

## 참고
- 음성 품질은 기기의 TTS에 따라 다릅니다. 안드로이드는 Google 음성, 윈도우는 Edge의 "Microsoft ... Online (Natural)" 한국어 목소리가 가장 자연스럽습니다.
- 기본 음성은 휴대폰 화면이 꺼지면 멈출 수 있어 재생 중엔 화면 꺼짐을 막습니다(Wake Lock). ElevenLabs 음성은 오디오 파일 재생이라 대부분 화면을 꺼도 계속 재생됩니다.
- 기본 수록 해설은 학습 보조용이며, 법규 수치 등은 최신 법령·교재로 확인하세요.
