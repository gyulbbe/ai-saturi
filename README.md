# AI 사투리

**AI로 다듬은 글에서 AI 말투만 골라 빨간 줄을 긋는다.** 바로 써 보기: https://gyulbbe.github.io/ai-saturi/

[![카페 후기에 빨간 줄이 그어진다. 줄을 누르고 답을 넣으면 지도의 배가 제미나이 섬 곁을 떠나 뭍으로 간다](docs/desk.gif)](https://gyulbbe.github.io/ai-saturi/)

후기, 공지, 상세페이지, 메일을 내 이름으로 올리기 직전에 펼치는 교정지다. 글을 붙이면 `다만`, `확인하는 것이 좋습니다`, `부담 없이` 같은 말에 줄이 그어진다. 줄을 누르면 어느 AI가 답 100편 가운데 몇 편에서 그 말을 하는지, 사람은 몇 편에서 하는지, 무엇으로 고칠지가 나온다. 겪은 사람만 답할 수 있는 자리에서는 고칠 말을 주지 않고 묻는다. “얼마나 기다렸나?” 그 자리에서 문장을 고쳐 쓰면 된다. 고친 자리는 빨간 글씨로 남아서, 다시 누르면 앞 글을 보고 그 자리만 되돌린다.

글은 기기를 떠나지 않는다. 줄을 긋고 고치는 데 AI를 부르지 않으므로 고친 글에 다른 AI 말투가 묻어나지 않는다.

내 글을 붙일 때마다 그어진 말이 그 기기의 [장부](https://gyulbbe.github.io/ai-saturi/#ledger)에 남는다. 몇 편이 쌓이면 자꾸 묻어 오는 말이 보이고, 그 말을 빼 달라는 부탁말을 복사해 다음 글을 맡길 때 붙인다.

[GenRank.com 개발 공모전 2027](https://www.genrank.com/ko-kr/contest)에 낸 작품이다. 심사 항목마다 볼 화면과 코드는 [맨 끝의 표](#심사-항목마다-볼-곳)에 모았다.

## 써 보기

- [누리집](https://gyulbbe.github.io/ai-saturi/)에 글을 붙인다.
- Node 22가 있으면 터미널에서 바로 쓴다.

  ```sh
  npx github:gyulbbe/ai-saturi 글.md            # 줄 그은 자리와 고칠 말
  npx github:gyulbbe/ai-saturi --fix 글.md      # 바로 고칠 수 있는 말만 고쳐 내보낸다
  npx github:gyulbbe/ai-saturi --max 3 글.md    # 100어절에 3곳을 넘으면 실패로 끝난다 (CI)
  ```

- [skills/ai-saturi](skills/ai-saturi/SKILL.md) 폴더를 `~/.claude/skills/`에 넣고 Claude Code에 “AI 사투리 빼 줘”라고 시킨다.

## 순위표를 방언 조사지로 읽는다

방언을 조사할 때는 여러 고장 사람에게 같은 것을 묻고 대답을 들리는 대로 받아 적는다. [GenRank.com](https://www.genrank.com/ko-kr)은 매주 여섯 AI에게 한국어 질문 2,900여 개를 똑같이 던지고 답을 글자 그대로 남긴다. 브랜드 순위를 내려고 모은 답이지만, 순위를 걷어 내고 말투만 읽으면 여섯 고장의 방언 조사지다.

2026년 12월 20일 주의 질문 2,938개 가운데 갈래마다 번갈아 1,348개를 골랐다. 거기에 여섯 AI가 한 답 7,945편과 챗GPT가 나오기 전에 사람이 쓴 웹 글 43,292토막에서 같은 말을 세었다. 사람보다 다섯 배 넘게 잦은 말에 빨간 줄(153가지)을, 세 배 넘는 말에 연필 줄(34가지)을 긋는다. ‘에 따라’처럼 사람 글 열 편에 한 편꼴로 나오는 말은 배수가 커도 연필로만 긋는다.

### 세어 보고 알게 된 것

2026년 12월 20일 주의 답으로 쟀다. ‘리’는 말투가 다른 만큼이다. 말투가 똑같으면 0리이고, 여섯 AI의 말투는 사람 말에서 225~326리 떨어져 있다. 출처: [GenRank.com](https://www.genrank.com/ko-kr)

| 알게 된 것 | 볼 곳 |
|---|---|
| 이름은 그대로인데 말투가 바뀐 AI가 둘 있다. 네이버 AI탭은 11월 29일과 12월 20일 사이에 답이 389어절에서 195어절로 줄었고, 구글 AI 개요는 10월 25일과 11월 29일 사이에 ‘특징’이 7분의 1로 줄고 가운뎃점이 다섯 배 넘게 늘었다. 이름이 그대로인 다른 때는 많아야 82리를 옮겨 갔는데 이 둘은 127리와 151리였다. | [말투 소식](https://gyulbbe.github.io/ai-saturi/news/) |
| ‘또한’은 억울하다. AI 말투로 소문났지만 사람이 7.6배 더 쓴다. ‘이를 통해’는 11배다. 소문난 말 36가지를 재니 23가지가 그랬다. | [억울한 말](https://gyulbbe.github.io/ai-saturi/innocent/) |
| 챗GPT의 말투가 사람 말에서 가장 멀고(326리) 네이버 AI탭이 가장 가깝다(225리). 섬끼리는 구글 AI 개요가 클로드, 제미나이와 180리로 가장 가깝다. | [말투 지도](https://gyulbbe.github.io/ai-saturi/map/) |
| ‘-더라고요’는 추천을 묻는 질문의 답에 거의 없다. 사람은 흔히 쓰는데 여섯 AI의 답에는 드문 말이 21가지다. | [사람 말](https://gyulbbe.github.io/ai-saturi/saram/) |
| 패션을 물으면 ‘데일리’가 전체 업종 평균의 21배, 식품을 물으면 ‘호불호’가 14배로 나온다. | [업종](https://gyulbbe.github.io/ai-saturi/field/) |
| 쓰지 말라고 미리 시키면 100어절에 8곳이던 빨간 줄이 사라진다(24편에 149곳 → 1곳). 글도 74어절에서 38어절로 짧아진다. 클로드로 시험했다. | [AI에게 미리 시키기](https://gyulbbe.github.io/ai-saturi/prompt/) |

## 잘못 그은 줄을 찾으면

그은 줄마다, 낱말 쪽마다 ‘GitHub에 알린다’가 있다. 누르면 낱말만 채워진 [이슈](https://github.com/gyulbbe/ai-saturi/issues/new/choose)가 열리고, 붙인 글은 딸려 가지 않는다. [사전](https://gyulbbe.github.io/ai-saturi/word/)에서 찾아 없는 말도 그 자리에서 알린다. 넣고 빼는 기준은 하나다. GenRank.com의 답에서 세어 사람 글보다 세 배 넘게 잦으면 넣고, 아니면 뺀다.

## 직접 돌리기

```sh
git clone https://github.com/gyulbbe/ai-saturi
cd ai-saturi
npm ci
npm test          # 줄 긋기와 고치기 시험
npm run dev       # http://localhost:4321/ai-saturi/
npm run site      # 누리집, 글꼴, 공유 그림을 만들고 빠진 것을 훑는다. Chrome이 깔려 있어야 한다
npm run test:screen   # 만든 누리집을 Chrome으로 눌러 본다. 휴대폰과 컴퓨터 폭에서 고치기, 장부, 듣기평가까지
```

Node 22를 쓴다. Windows에서 폴더 이름에 한글이 있으면 Node 22.13.1이 `.js`를 읽다 멈추는 것을 겪었다. 영문 폴더에 두면 된다.

세어 낸 숫자가 `data/stats`에 있어서 여기까지는 API 키 없이 된다. 새 주를 직접 받으려면 `.env.example`을 `.env`로 복사해 [GenRank API 키](https://www.genrank.com/api-key)를 적고 다음을 돌린다.

```sh
npm run collect -- index               # 주, 모델, 업종, 질문 목록
npm run collect -- latest --max 900    # 최근 주의 답 원문. 하루 한도에 걸리면 다음 날 이어 받는다
npm run refresh                        # 다시 세어 data/stats를 바꾼다
```

사람 글까지 다시 세려면 [mC4](https://huggingface.co/datasets/allenai/c4)의 `multilingual/c4-ko.tfrecord-00000-of-01024.json.gz`부터 `00003`까지 네 조각(149MB)을 `data/corpus/mc4-ko/`에 넣고 `npm run stats -- --human`을 돌린다.

## 쓴 GenRank API 경로

모두 `https://www.genrank.com/api/v2`의 GET이고 `language=ko`를 붙인다. 화면이 아니라 수집 스크립트에서만 부른다.

| 경로 | 쓰는 곳 |
|---|---|
| `/runs` | 끝난 주를 찾는다. 새 주가 없으면 답을 받지 않는다 |
| `/models` | 그 주에 잰 AI 모델 이름 |
| `/categories` | 업종 나누기와 GenRank.com 업종 쪽 링크 |
| `/categories/{key}/questions` | 질문 목록 |
| `/questions/results?slugs=` | 최근 주의 답 원문. 한 번에 50문항 |
| `/questions/{slug}/results?week=` | 지난 주의 답 원문. 정해 둔 질문 120개로 모델 세대를 견준다 |

받은 응답은 저장해 두고 ETag로 바뀐 것만 다시 받는다. 한도에 걸리면 멈추고 다음에 이어 받는다. 키를 저장소 비밀 값 `GENRANK_API_KEY`에 넣어 두면 월요일마다 [weekly.yml](.github/workflows/weekly.yml)이 새 주를 받아 다시 세고 배포한다. 키가 없으면 건너뛰고, 화면에는 마지막으로 잰 주가 그대로 적힌다.

## 어떻게 재나

1. 답 원문에서 출처 표시, 주소, 안내 문구를 걷어 내고 [표제어](engine/lexicon.mjs)마다 몇 편에 나왔는지, 1만 어절에 몇 번 나왔는지 센다.
2. 사람 글도 똑같이 센다. 전체 글과 추천하는 글을 따로 세어 사람이 더 많이 쓴 쪽과 견준다.
3. 여섯 AI와 사람의 빈도 차이를 [거리](scripts/lib/drift.mjs)로 바꾸어 [지도](scripts/map.mjs)에 놓는다. 가로 자리는 뭍까지의 거리 그대로다. 글을 붙이면 어느 섬 말씨에 가까운지는 [베이즈 방식으로](engine/locate.mjs), 뭍까지 몇 리인지는 섬을 잴 때와 같은 자로 재서 배를 띄운다. AI 말투를 하나 지울 때마다 배가 뭍으로 간다.
4. 정해 둔 질문 120개의 답을 주마다 받아, 두 주에 다 있는 질문만 견주어 말투가 [바뀐 때](scripts/moves.mjs)를 찾는다. 사전에 치우친 결과가 아닌지 어절 끝 두 글자 1,000가지로 [다시 재어](scripts/crosscheck.mjs) 확인했다.

익히지 않은 답으로 [시험하면](scripts/validate.mjs) 섬을 90.7% 맞힌다. 찍으면 17%다. 사람 글을 AI로 잘못 본 것은 0.7%였다. 글이 짧으면 나빠져서 80어절이면 71.2%, 40어절이면 59.5%다. 40어절이 안 되면 섬을, 20어절이 안 되면 거리도 말하지 않는다. AI에게 메모를 주고 다듬게 한 글은 섬을 거의 못 맞힌다. 이런 [한계](https://gyulbbe.github.io/ai-saturi/method/)도 화면에 적었다. 남의 글이 AI 글인지 가리는 데 쓸 수 없다.

## 화면 폭마다 확인한 것

![휴대폰, 태블릿, 컴퓨터 폭의 화면](docs/widths.png)

배포할 때마다 [tests/screen](tests/screen/screen.test.mjs)이 Chrome으로 직접 눌러 보고, 하나라도 걸리면 올리지 않는다.

| 확인한 것 | 결과 |
|---|---|
| 320, 375, 390, 768, 1280px에서 가로로 넘치는 쪽 | 없음 |
| 휴대폰(375px)에서 받는 글꼴 | 첫 화면 157KB, 낱말 쪽 92KB. 쪽에 나오는 글자만 담아 [10분의 1로 줄였다](scripts/fonts.mjs). 고칠 때 새로 나올 글자 137KB는 화면이 뜬 뒤 한가할 때 받는다 |
| 글꼴이 0.6초 늦게 올 때 화면이 밀리는 정도(CLS, 375px) | 첫 화면도 낱말 쪽도 0.001 아래. 임시 글꼴의 폭과 높이를 본 글꼴과 [같게 해 두었다](src/styles/global.css) |
| 자판만으로 줄 고르기, 고치기, 되돌리기 | 됨 |
| 인터넷이 끊겨도 줄 긋기 | 됨. 글을 보내는 요청 0건 |
| 종이에 찍기 | 줄 그은 글과 지도, 출처만 찍힌다 |
| 자바스크립트를 끈 화면 | 사전, 지도, 숫자는 그대로 읽힌다 |

## 글과 키

- 붙인 글은 브라우저 안에서만 다룬다. 글을 받는 서버가 없다.
- 장부에는 붙인 때, 길이, 그어진 말의 이름만 그 기기에 적는다. 글은 적지 않고, ‘장부 지우기’를 누르면 다 지운다.
- GenRank API 키는 `.env`와 저장소 비밀 값에만 있다. 커밋과 푸시 전에 [검사 스크립트](scripts/check-secrets.mjs)가 돌고, 배포할 때 지난 커밋과 배포 파일을 한 번 더 훑는다.
- 답 원문은 저장소에 올리지 않는다. 세어 낸 숫자와 60자 이하 인용만 싣고, 인용마다 GenRank.com의 그 질문으로 가는 링크를 붙였다.

## 자료와 도구, AI가 한 일

- AI 답은 [GenRank.com](https://www.genrank.com/ko-kr) 공개 API v2로 받았다.
- 사람 글은 Allen AI가 ODC-BY로 공개한 [mC4](https://huggingface.co/datasets/allenai/c4) 한국어판이다. 원문은 싣지 않는다.
- 글꼴은 본명조(Noto Serif KR), IBM Plex Sans KR, 나눔손글씨 펜을 [Fontsource](https://fontsource.org)로 받는다. 모두 SIL OFL 1.1이다.
- 누리집은 Astro와 Tailwind CSS로 짜고, 공유 그림과 글꼴은 Playwright, sharp, subset-font로 만든다.
- 코드, 사전의 표제어와 뜻풀이, 화면 글은 Claude Code(Claude Opus 5.6)로 썼다. 첫 화면의 보기 글 네 편도 AI 말투가 잘 보이게 지은 글이다. 숫자는 AI가 지어내지 않고 `scripts/`가 센다. 그림은 모두 코드로 그렸다.
- 코드는 [MIT](LICENSE)로 푼다. 자료와 글꼴의 조건은 [NOTICE](NOTICE)에 있다.

## 심사 항목마다 볼 곳

| 항목 | 화면에서 | 코드에서 |
|---|---|---|
| 독창성 | [교정지](https://gyulbbe.github.io/ai-saturi/). 순위, 점검 보고서, AI끼리 견주는 표가 아니라 남의 답으로 내 글을 고친다 | [src/scripts/desk.ts](src/scripts/desk.ts) |
| 데이터의 새 쓰임 | 브랜드 순위용 답 원문을 말투 자료로 쓴다. 여기 아니면 못 보는 사실은 [말투 소식](https://gyulbbe.github.io/ai-saturi/news/)과 [억울한 말](https://gyulbbe.github.io/ai-saturi/innocent/)에 근거 문장과 함께 있다 | [scripts/stats.mjs](scripts/stats.mjs), [scripts/moves.mjs](scripts/moves.mjs) |
| 사용자와 문제 | AI로 다듬은 글을 내 이름으로 올리기 직전의 사람. 첫 화면에 보기 글이 이미 펼쳐져 있어 읽지 않고 눌러 본다. 다음 글을 쓸 때는 [장부](https://gyulbbe.github.io/ai-saturi/#ledger)에 쌓인 내 버릇을 보러 온다 | [src/pages/index.astro](src/pages/index.astro), [src/scripts/ledger.ts](src/scripts/ledger.ts) |
| 핵심 기능 | 글을 바꾸면 줄, 고칠 말, 배의 자리가 달라진다. 고치기, 고쳐 쓰기, 한 곳만 되돌리기, 복사까지 한 화면에서 끝난다 | [engine/](engine), 시험은 [tests/](tests) |
| 디자인과 만듦새 | 흰 종이, 검은 잉크, 빨간 펜, 연필. 색은 넷뿐이고 카드 격자와 아이콘이 없다. 폭마다 확인한 것은 [위](#화면-폭마다-확인한-것) | [src/styles/global.css](src/styles/global.css), [src/components/SeaChart.astro](src/components/SeaChart.astro) |
| 검색 노출 | [낱말](https://gyulbbe.github.io/ai-saturi/word/daman/) 187쪽, [질문](https://gyulbbe.github.io/ai-saturi/q/attractions-families-ko/) 105쪽, [업종](https://gyulbbe.github.io/ai-saturi/field/products-fashion/) 38쪽, [AI](https://gyulbbe.github.io/ai-saturi/ai/claude/) 6쪽이 저마다 제목, 설명, 공유 그림을 갖고 [사이트맵](https://gyulbbe.github.io/ai-saturi/sitemap.xml)에 실린다 | [scripts/check-site.mjs](scripts/check-site.mjs)가 쪽마다 훑는다 |
| GenRank.com 연결 | 인용마다 그 질문의 GenRank.com 쪽으로 간다. 숫자 옆에는 측정 주를 적었다 | [src/components/Source.astro](src/components/Source.astro), [Quote.astro](src/components/Quote.astro) |
| 안정성 | 새 주를 못 받으면 까닭이 화면 위에 뜨고 지난 숫자를 그대로 쓴다. 키는 [커밋, 배포 전에 검사](#글과-키)한다 | [scripts/lib/genrank.mjs](scripts/lib/genrank.mjs), [scripts/check-secrets.mjs](scripts/check-secrets.mjs) |

이 README도 같은 빨간 펜을 거쳤다. `npm run check`가 누리집 글과 함께 잰다.
