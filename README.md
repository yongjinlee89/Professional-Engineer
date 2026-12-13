# 건설기계기술사 귀공부

모르는 용어만 골라서, 10~20분짜리 음성 강의로 들려주는 공부용 웹앱입니다. 폰·PC 브라우저에서 모두 동작하고, 서버 없이 GitHub Pages로 배포합니다.

## 기능
- **진단**: 용어 카드를 보고 `몰라요 / 애매해요 / 알아요` 판정 (PC는 키보드 1·2·3, 스페이스=정의 보기)
- **글에서 용어 찾기**: 기출문제·교재 문장을 붙여넣으면 들어 있는 용어만 골라 진단
- **듣기**: 10·15·20분을 고르면 모르는 용어(몰라요 먼저, 덜 들은 순서)로 강의를 만들어 브라우저 음성(TTS)으로 읽어줌. 시간이 남으면 복습 라운드 반복
- **용어집**: 검색·필터, 용어별 듣기, **내 용어 추가**(교재에 있는 용어를 직접 넣으면 강의에 포함)
- **고품질 음성**: 모든 기본 용어 설명을 신경망 음성으로 미리 녹음해 둠. 키·비용 없음, 화면 꺼도 재생
- **실제 기출 반영**: 27개 회차 837문항(98~138회, 큐넷 공개 기출 등)을 용어와 대조. 용어마다 출제 횟수(★★★ 3회차 이상), 용어집에서 실제 기출 문제 확인, 진단·강의 모두 빈출 우선
- **설정**: 목소리·속도(기본 1.15배), 학습 기록 내보내기/가져오기(폰↔PC 이동)
- PWA: 홈 화면에 추가, 오프라인 사용

학습 기록은 각 기기 브라우저(localStorage)에만 저장됩니다.

## 파일 구조
```
index.html            화면
css/style.css         스타일
js/app.js             진단·강의 생성·음성 재생 로직
data/terms-*.js       기본 용어 데이터 (분야별, 536개)
data/kichul.js        실제 기출 문제와 용어 연결 (자동 생성)
data/freq.js          분야 재배치
js/lecture.js         강의 문장 만들기 (앱·녹음 스크립트 공용)
audio/                미리 녹음된 음성 + manifest.js
tools/                음성 녹음 스크립트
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

## 기출 데이터 갱신
`tools/kichul-map.jsonl` (문항별 연결 용어) 을 고친 뒤 `node tools/build_kichul.js`

## 고품질 음성 녹음 (용어를 추가·수정했을 때)
기본 수록 용어의 모든 문장은 `audio/` 에 미리 녹음된 MP3로 재생됩니다 (Microsoft 신경망 음성 ko-KR-SunHiNeural, edge-tts 사용, 개인 학습용).
```
pip install edge-tts
node tools/collect_texts.js
python tools/build_audio.py
```
새로 생기거나 바뀐 문장만 녹음하고, 안 쓰는 파일은 지웁니다. 녹음이 없는 문장(앱에서 추가한 내 용어 등)은 기기 내장 음성으로 읽습니다.

## 참고
- 기기 내장 음성은 휴대폰 화면이 꺼지면 멈출 수 있어 그때만 화면 꺼짐을 막습니다(Wake Lock).
- 기본 수록 해설은 학습 보조용이며, 법규 수치 등은 최신 법령·교재로 확인하세요.
