# AI 사투리

**AI가 아무 데나 쓰는 말에 빨간 줄을 긋는다.** AI가 써 준 후기, 공지, 메일을 올리기 전에 붙여 본다. 바로 써 보기: https://gyulbbe.github.io/ai-saturi/

[![카페 후기의 ‘조용한 편이라’가 맨 위에 놓이고, AI가 강아지, 고양이, 앵무새를 두고 같은 말을 쓴 문장이 그 아래로 줄을 맞춘다. 밑의 종이에서는 그 말에 빨간 줄이 그어져 있다. 줄을 눌러 겪은 일로 고치면 말투 지도에서 내 글을 나타내는 배가 사람 말 쪽 뭍으로 간다](docs/desk.gif)](https://gyulbbe.github.io/ai-saturi/)

클로드에게 메모를 주고 카페 후기를 써 달라고 했다. 받은 글에 “매장이 조용한 편이라”가 있다. AI는 강아지에도, 고양이에도, 앵무새에도 그 말을 썼다.

| | 같은 말을 쓴 답 (2026년 12월 20일 주) | GenRank.com의 질문 |
|---|---|---|
| 카페 후기 | “매장이 **조용한 편이라** 책을 읽거나” | |
| 강아지에도 | 클로드 “체구가 작고 **조용한 편이라** 실내 생활에” | [‘아파트에서 키우기 좋은 강아지 품종은?’](https://www.genrank.com/ko-kr/q/dog-breeds-apartment-living-ko) |
| 고양이에도 | 네이버 AI탭 “차분하고 **조용한 편이라** 가족과 여유롭게” | [‘가족에게 가장 좋은 고양이 품종은?’](https://www.genrank.com/ko-kr/q/cat-breeds-families-ko) |
| 앵무새에도 | 제미나이 “소리도 비교적 **조용한 편이라** 아파트나” | [‘키우기 좋은 앵무새 종류 뭐 있어?’](https://www.genrank.com/ko-kr/q/pets-best-general-2) |

글을 붙이면 맨 위에 이런 짝부터 뜨고, 그림으로 저장해 보낼 수 있다. 그 밑의 종이에서는 AI가 아무 데나 쓰는 말마다 빨간 줄이 그어진다. 줄을 누르면 고칠 말이 나온다. 겪은 사람만 답할 수 있는 자리에서는 고칠 말을 주지 않고 묻는다. “얼마나 그랬나? 겪은 대로 적으면?” 다 고치면 그 자리에서 복사해 올린다.

AI의 답을 채점하지 않는다. [GenRank.com](https://www.genrank.com/ko-kr)이 모은 여섯 AI의 답 7,945편은 말투를 재는 자로 쓰고, 고치는 것은 내가 올릴 글이다. 사람 글보다 다섯 배 넘게 자주 나온 말에 빨간 줄을 긋고, 새 주를 받으면 다시 센다. ‘조용한 편이라’ 같은 ‘-ㄴ 편입니다’ 꼴의 말은 클로드가 답 100편에 25편꼴로 쓰고, 사람은 글 100편에 1.1편꼴로 쓴다.

글은 기기를 떠나지 않는다. 줄을 긋고 고치는 데 AI를 부르지 않으므로 고친 글에 다른 AI 말투가 묻어나지 않는다. 내 글을 붙일 때마다 그어진 말이 그 기기의 [장부](https://gyulbbe.github.io/ai-saturi/#ledger)에 남는다. 몇 편이 쌓이면 자꾸 묻어 오는 말이 보이고, 그 말을 빼 달라는 부탁 문구를 복사해 다음 글을 맡길 때 붙인다.

## 써 보기

- [누리집](https://gyulbbe.github.io/ai-saturi/)에 글을 붙인다.
- Node 22.12 이상이 있으면 터미널에서 바로 쓴다.

  ```sh
  npx github:gyulbbe/ai-saturi 글.md            # 줄 그은 자리와 고칠 말
  npx github:gyulbbe/ai-saturi --fix 글.md      # 바로 고칠 수 있는 말만 고쳐 내보낸다
  npx github:gyulbbe/ai-saturi --max 3 글.md    # 100어절에 3곳을 넘으면 실패로 끝난다 (CI)
  ```

- [skills/ai-saturi](skills/ai-saturi/SKILL.md) 폴더를 `~/.claude/skills/`에 넣고 Claude Code에 “AI 사투리 빼 줘”라고 시킨다.

## 직접 돌리기

```sh
git clone https://github.com/gyulbbe/ai-saturi
cd ai-saturi
npm ci
npm run dev           # http://localhost:4321/ai-saturi/
npm test              # 줄 긋기, 고치기, 수집, 알림 시험
npm run site && npm run test:screen   # 누리집을 만들어 Chrome으로 눌러 본다
```

세어 낸 숫자가 `data/stats`에 있어서 API 키 없이 된다. 새 주를 직접 받을 때만 `.env.example`을 `.env`로 복사해 [GenRank API 키](https://www.genrank.com/api-key)를 적는다([새 주를 받아 다시 세기](#새-주를-받아-다시-세기)).

## 쓴 GenRank API 경로

모두 `https://www.genrank.com/api/v2`의 GET이고 `language=ko`를 붙인다. 키가 드러나지 않게 [수집 스크립트](scripts/collect.mjs)에서만 부르고, 화면은 거기서 센 결과를 보인다.

| 경로 | 받는 것 | 화면에서 |
|---|---|---|
| `/questions/results?slugs=` | 최근 주의 답 원문. 한 번에 50문항 | 빨간 줄, 맞댄 문장, 막대와 인용, 겹치는 말, 지도, 사전, 퀴즈 |
| `/questions/{slug}/results?week=` | 지난 여러 주의 답 원문. 정해 둔 질문 120개 | [말투 소식](https://gyulbbe.github.io/ai-saturi/news/) |
| `/categories` | 업종 | [업종별 말투](https://gyulbbe.github.io/ai-saturi/field/), 겹치는 말을 찾을 여섯 업종, 업종 링크 |
| `/categories/{key}/questions` | 질문 목록 | [질문별 첫마디](https://gyulbbe.github.io/ai-saturi/q/), 인용마다 붙는 질문 |
| `/models` | 그 주에 잰 AI 모델 이름 | 말투 소식의 모델 이름 |
| `/runs` | 끝난 주 | 숫자 옆의 측정 주, 새 주를 못 받았다는 알림 |

받은 응답은 저장해 두고 ETag로 바뀐 것만 다시 받는다. 한도에 걸리면 멈추고 다음에 이어 받는다. 저장소 비밀 값 `GENRANK_API_KEY`에 키를 넣어 두면 월요일마다 [weekly.yml](.github/workflows/weekly.yml)이 새 주를 받아 다시 세고 배포한다. 재는 모델이 새것으로 바뀌면 만든 회사를 보고 [같은 AI에 잇는다](scripts/lib/turns.mjs). 새 모델이 여섯 가운데 어느 것인지 가릴 수 없으면 지난 주의 숫자를 그대로 두고 까닭을 쪽 맨 위에 띄운다.

## 안 될 때

빈 결과, 못 읽는 글, 느린 응답, 못 받음, API 오류, 묵은 숫자를 저마다 다른 말로 알린다. 첫 화면 주소 끝에 `?try=이름`을 붙이면 그때의 화면이 열린다. 보기: https://gyulbbe.github.io/ai-saturi/?try=api

`api`부터 `model`까지는 까닭만 적었다. 화면에는 “2026년 12월 25일에 새 주의 답을 받지 못했다.”가 앞에, “그래서 2026년 12월 20일 주의 숫자를 보인다.”가 뒤에 붙는다.

| 이름 | 때 | 화면에 뜨는 말 |
|---|---|---|
| `empty` | 붙인 글이 없다 | 빈 종이다. 고칠 글을 붙이면 줄을 긋는다. |
| `foreign` | 한글이 없는 글을 붙였다 | 한글이 거의 없다. 이 사전은 한국어 말투만 안다. |
| `long` | 글이 너무 길다 | 글이 24,000자다. 한 번에 20,000자까지 읽으니 나눠서 붙인다. |
| `clean` | 그을 말이 없다 | 44어절에 빨간 줄이 없다. |
| `apart` | 대 본 답과 겹치는 말이 없다 | 이 글에는 모바일 게임 답과 겹치는 말이 하나도 없다. |
| `slow` | 교정기가 3초 넘게 안 온다 | 연결이 느리다. 교정기를 3초 넘게 받고 있다. 글과 빨간 줄은 먼저 읽을 수 있다. |
| `fail` | 교정기를 못 받았다 | 교정기를 받지 못했다. 빨간 줄은 보이지만 눌러도 카드가 펴지지 않는다. |
| `words-slow` | AI의 문장이 3초 넘게 안 온다 | 연결이 느리다. AI 답에서 고른 문장을 3초 넘게 받고 있다. |
| `words-fail` | AI의 문장을 못 받았다 | AI 답에서 고른 문장을 받지 못했다. 새로 붙인 글에도 줄과 고칠 말은 나오지만, 그 말을 또 어디에 썼는지는 찾지 못한다. |
| `api` | GenRank API가 오류를 냈다 | GenRank API가 오류를 돌려주었다(503). |
| `timeout` | GenRank API가 답하지 않는다 | GenRank API가 60초 안에 답하지 않았다. |
| `network` | GenRank API에 닿지 못했다 | GenRank API에 닿지 못했다. |
| `key` | GenRank API가 키를 받아 주지 않는다 | GenRank API가 키를 받아 주지 않았다(401). |
| `quota` | API 한도를 다 썼다 | API로 받을 수 있는 양을 다 썼다. |
| `none` | GenRank API가 빈 답을 주었다 | GenRank API가 빈 답을 돌려주었다. |
| `model` | GenRank.com이 재는 AI가 이 사전에 없는 모델로 바뀌었다 | GenRank.com이 재는 모델이 바뀌었는데 여섯 AI 가운데 어느 것에 이을지 아직 정하지 못했다. |
| `stale` | 두 주 넘게 새 주를 못 받았다 | 숫자가 2026년 12월 20일 주에 머물러 있다. 그 뒤에 나온 주는 아직 받지 못했다. |

알리는 말은 모두 [src/lib/notices.mjs](src/lib/notices.mjs)에 있고, [화면 시험](tests/screen/screen.test.mjs)이 이름마다 열어 보고 그 말이 화면 안에 보이는지 확인한다. 터미널 도구는 틀린 옵션, 빈 글, 폴더, 없는 파일, UTF-8이 아닌 글을 받으면 까닭을 적고 종료 코드 2로 끝난다.

## 쪽마다 제목, 설명, 공유 그림이 다르다

낱말 190쪽, 질문 105쪽, 업종 38쪽, AI 6쪽과 그 밖의 11쪽이 저마다 제목, 설명, 공유 그림을 갖는다. [Page.astro](src/layouts/Page.astro)가 쪽마다 머리에 적고, [check-site.mjs](scripts/check-site.mjs)가 모든 쪽을 열어 하나라도 겹치거나 빠지면 배포를 멈춘다. 본문은 자바스크립트 없이도 첫 HTML에 들어 있다.

| 쪽 | 제목 | 공유 그림 |
|---|---|---|
| [/word/daman/](https://gyulbbe.github.io/ai-saturi/word/daman/) | ‘다만’은 누구 말투인가: AI 사투리 사전 | `og/word-daman.png` |
| [/q/attractions-families-ko/](https://gyulbbe.github.io/ai-saturi/q/attractions-families-ko/) | “가족이 가기 좋은 명소는?” 여섯 AI의 첫마디 | `og/q-attractions-families-ko.png` |
| [/field/products-fashion/](https://gyulbbe.github.io/ai-saturi/field/products-fashion/) | 패션 및 의류 글에 밴 AI 말투: ‘데일리’, ‘잘 어울립니다’, ‘세련된’ | `og/field-products-fashion.png` |
| [/ai/claude/](https://gyulbbe.github.io/ai-saturi/ai/claude/) | 클로드 말투: ‘평가가 많습니다’, ‘언급됩니다’, ‘좁혀서’ | `og/ai-claude.png` |

## 숫자를 누르면 GenRank.com의 그 쪽이 열린다

| 화면에서 | 열리는 쪽 |
|---|---|
| 맞댄 문장과 ‘앵무새에도 씀’ 같은 손글씨 | 그렇게 답한 [질문](https://www.genrank.com/ko-kr/q/pets-best-general-2) |
| 낱말만 바꿔 쓴 문장 23개의 물은 말 | 그렇게 답한 [질문](https://www.genrank.com/ko-kr/q/education-home-learning-transactional-general) |
| 겹치는 말을 찾은 답(‘모바일 게임 질문에 AI가 한 답 42편’) | 그 [업종](https://www.genrank.com/ko-kr/c/content-gaming-mobile) |
| 말마다 센 숫자(‘클로드 58’) | 그 AI가 그 말을 쓴 답의 [질문](https://www.genrank.com/ko-kr/q/architecture-firms-deliver-design-budget-ko) |
| 인용한 문장 | 그 문장이 나온 질문 |
| 업종별 말투의 출처 | 그 업종 |
| 말투 소식, 근거로 단 곳 | 두 주에 견준 질문, GenRank.com을 근거로 단 답의 질문 |

숫자 옆에는 측정 주를 적었다. 본문에 GenRank.com 홈으로만 가는 출처가 있으면 check-site.mjs가 배포를 멈춘다.

## 세어 보고 알게 된 것

2026년 12월 20일 주의 답으로 쟀다. ‘리’는 말투가 얼마나 다른지 재려고 만든 눈금이고, 똑같으면 0리다.

| 알게 된 것 | 볼 곳 |
|---|---|
| 구글 AI 개요는 “더 딱 맞는 게임을 골라드릴 수 있도록 아래 내용을 알려주시겠어요?”라는 문장을 ‘게임을’만 ‘학습지를’, ‘팟캐스트를’로 갈아 끼우며 23번 썼다. 네이버 AI 브리핑은 답 1,343편 가운데 160편에 ‘커피머신 선택 시 고려 사항’ 꼴의 제목을 달았다. | [AI마다의 말투](https://gyulbbe.github.io/ai-saturi/ai/google/#blanks) |
| 모바일 게임, 트로트 가수, 골프장, 가구, 산, 록 밴드를 물은 답에 다른 질문의 AI 답을 대 보니 100어절에 32어절이 겹쳤다. 사람 글은 15어절이다. 여섯 가지의 가운데값이고, 모바일 게임만 보면 36어절과 16어절이다. | [겹치는 말](https://gyulbbe.github.io/ai-saturi/method/#against) |
| ‘또한’은 억울하다. AI 말투로 소문났지만 사람이 7.6배 더 쓴다. ‘이를 통해’는 11배다. 소문난 말 36가지를 재니 23가지가 그랬다. | [억울한 말](https://gyulbbe.github.io/ai-saturi/innocent/) |
| 이름은 그대로인데 말투가 바뀐 AI가 둘 있다. 네이버 AI탭은 11월 29일 주와 12월 6일 주 사이에 답이 평균 390어절에서 201어절로 줄었고, 구글 AI 개요는 11월 15일 주까지와 11월 22일 주부터를 따로 모아 세면 ‘특징’이 1만 어절에 66번에서 14번으로 줄고 가운뎃점이 네 배 넘게 늘었다. 둘 다 한 주 사이에 127리를 옮겨 갔다. 이름이 그대로인 다른 때는 많아야 63리다. | [말투 소식](https://gyulbbe.github.io/ai-saturi/news/) |
| GenRank.com에 실린 질문을 그대로 물었을 때 네이버 AI 브리핑은 답 1,344편(말투를 잴 때 뺀 짧은 답까지 센 수) 가운데 630편에 GenRank.com을 근거로 달았다. 다른 질문에도 그런지는 재지 않았다. 같은 질문 98개로 매주 재니 11월 8일 주까지 0편, 11월 15일 주에 처음 4편, 12월 20일 주에 40편이다. 네이버 AI탭은 답에 “순위는 2026년 12월 13일 GenRank.com이 AI 서비스 6곳의 답변을 집계한 결과입니다.”라고 적었다. 그 여섯 곳에는 네이버 AI탭도 들어 있다. | [근거로 단 곳](https://gyulbbe.github.io/ai-saturi/news/#genrank) |
| ‘하나만 고르라면’이나 ‘하나만 꼽자면’ 같은 말은 챗GPT의 답 100편에 34편꼴로 나온다. 다른 다섯 AI는 많아야 0.5편이다. | [사전](https://gyulbbe.github.io/ai-saturi/word/hanaman/) |
| ‘-더라고요’나 ‘-더라’로 말을 맺은 AI 답은 100편에 0.1편꼴이다(7,945편에 9편). 사람 글은 100편에 3.3편이다. | [사람 말](https://gyulbbe.github.io/ai-saturi/saram/) |
| 챗GPT의 말투가 사람 말에서 가장 멀고(327리) 네이버 AI탭이 가장 가깝다(226리). 섬끼리는 구글 AI 개요와 클로드가 180리로 가장 가깝다. | [말투 지도](https://gyulbbe.github.io/ai-saturi/map/) |
| 패션을 물으면 ‘데일리’가 전체 업종 평균의 21배, 식품을 물으면 ‘호불호’가 14배로 나온다. | [업종](https://gyulbbe.github.io/ai-saturi/field/) |
| 쓰지 말라고 미리 시키면 100어절에 3곳이던 빨간 줄이 사라진다(24편에 75곳 → 1곳). 글도 74어절에서 38어절로 짧아진다. 클로드로 시험했다. | [AI에게 미리 시키기](https://gyulbbe.github.io/ai-saturi/prompt/) |

AI마다 답을 한데 모아 재면 사람 말에서 226~327리 떨어져 있다. 답 한 편씩 재면 보통 230~290리, 사람 글 한 편은 60리쯤이다.

질문 1,348개에 여섯 AI면 8,088편인데, 15어절이 안 되는 답과 한글이 절반이 안 되는 답, 빈 답 143편은 말투를 잴 수 없어 뺐다. 그 가운데 105편은 네이버 AI탭의 답으로, “어느 지역에서 찾으시나요?”처럼 되묻기만 한 것이 많다. GenRank.com을 근거로 단 답을 셀 때는 빈 답만 뺐다. 출처: [GenRank.com](https://www.genrank.com/ko-kr)

## 순위표를 방언 조사지로 읽는다

방언을 조사할 때는 여러 고장 사람에게 같은 것을 묻고 대답을 들리는 대로 받아 적는다. [GenRank.com](https://www.genrank.com/ko-kr)은 매주 여섯 AI에게 한국어 질문 2,900여 개를 똑같이 던지고 답을 글자 그대로 남긴다. 브랜드 순위를 내려고 모은 답이지만, 순위를 걷어 내고 말투만 읽으면 여섯 고장의 방언 조사지다.

2026년 12월 20일 주의 질문 2,938개 가운데 갈래마다 번갈아 1,348개를 골랐다. 거기에 여섯 AI가 한 답 7,945편과 챗GPT가 나오기 전에 사람이 쓴 웹 글 43,292토막에서 같은 말을 세었다. 여섯 AI 가운데 하나라도 사람보다 다섯 배 넘게 자주 쓰는 말에 빨간 줄(155가지)을, 세 배 넘게 자주 쓰는 말에 연필 줄(32가지)을 긋는다. ‘에 따라’처럼 사람 글 열 편에 한 편꼴로 나오거나 그보다 흔한 말은 배수가 커도 연필로만 긋는다. 굵은 글씨, 제목, 글머리표, 번호는 사람 글을 모을 때 지워진 기호라 견줄 수 없어서 답에 나온 수만 보고 긋는다.

## 어떻게 재나

1. 답 원문에서 출처 표시, 주소, 안내 문구를 걷어 내고 [표제어](engine/lexicon.mjs)마다 몇 편에 나왔는지, 1만 어절에 몇 번 나왔는지 센다. 표제어 하나에 비슷한 말을 묶는다. ‘세련된’의 숫자에는 ‘트렌디한’도 들어 있다. 이렇게 묶어 센 말은 [낱말 쪽](https://gyulbbe.github.io/ai-saturi/word/seryeon/)에 [그 꼴](scripts/evidence.mjs)과 편수를 적었다.
2. 사람 글도 똑같이 센다. 전체 글과 추천하는 글을 따로 세어 사람이 더 많이 쓴 쪽과 견준다.
3. 여섯 AI와 사람의 빈도 차이를 [거리](scripts/lib/drift.mjs)로 바꾸어 [지도](scripts/map.mjs)에 놓는다. 가로 자리는 뭍까지의 거리 그대로다. 글을 붙이면 어느 섬 말씨에 가까운지는 [베이즈 방식으로](engine/locate.mjs), 뭍까지 몇 리인지는 섬을 잴 때와 같은 자로 재서 배를 띄운다. AI 말투를 하나 지울 때마다 배가 뭍으로 간다.
4. 정해 둔 질문 120개의 답을 5월 17일 주부터 13개 주 치 받아(10월 25일 주부터는 매주), 두 주에 다 있는 질문만 견주어 말투가 [바뀐 때](scripts/moves.mjs)를 찾는다. 그 사이 GenRank.com 방법론의 판이 바뀌었으면 화면에 함께 적는다. 사전에 치우친 결과가 아닌지 어절 끝 두 글자 1,000가지로 [다시 재어](scripts/crosscheck.mjs) 확인했다.
5. 줄 그은 말이 든 문장 2,000개를 AI의 답에서 [골라 두고](scripts/elsewhere.mjs), 붙인 글의 줄마다, 줄 그은 어절이 글자까지 똑같은 문장 가운데 앞뒤 말까지 가장 닮은 것을 [찾는다](engine/elsewhere.mjs). 카페 후기에 카페를 물은 답을 대지 않게 글감이 겹치는 답은 뺀다.
6. 서로 상관없는 여섯 가지를 물은 답에 나온 어절을 모아 두고, 붙인 글의 어절이 [거기에도 있는지](engine/against.mjs) 본다. 문장 부호를 떼고 글자가 똑같거나 사전의 같은 표제어에 걸려야 같은 말로 친다. 그 말이 정말 글감과 상관없이 쓰이는지는 갈래가 다른 답과 사람 글 43,292토막을 [대 보아](scripts/against.mjs) 확인했다.
7. 답에 붙은 근거 주소에서 GenRank.com을 [세어](scripts/loop.mjs), 같은 질문끼리 주마다 견준다. 본문에 그 이름을 적은 답도 센다.
8. 한 AI의 답에서 낱말 하나만 다르고 나머지는 글자까지 같은 문장을 [찾아](scripts/blanks.mjs) 몇 편에 나왔는지 센다.

익히지 않은 답으로 [시험하면](scripts/validate.mjs) 섬을 90.9% 맞힌다. 일곱 가지(여섯 AI와 사람)에서 찍으면 14%다. 사람 글을 AI로 잘못 본 것은 0.7%였다. 글이 짧으면 나빠져서 80어절이면 71.2%, 40어절이면 59.5%다. 40어절이 안 되면 섬을, 20어절이 안 되면 거리도 말하지 않는다. AI에게 메모를 주고 다듬게 한 글은 섬을 거의 못 맞힌다. 이런 [한계](https://gyulbbe.github.io/ai-saturi/method/)도 화면에 적었다. 남의 글이 AI 글인지 가리는 데 쓸 수 없다.

## 새 주를 받아 다시 세기

```sh
npm run collect -- index               # 주, 모델, 업종, 질문 목록
npm run collect -- latest --max 900    # 최근 주의 답 원문. 하루 한도에 걸리면 다음 날 이어 받는다
npm run refresh                        # 다시 세어 data/stats를 바꾼다
```

사람 글까지 다시 세려면 [mC4](https://huggingface.co/datasets/allenai/c4)의 `multilingual/c4-ko.tfrecord-00000-of-01024.json.gz`부터 `00003`까지 네 조각(149MB)을 `data/corpus/mc4-ko/`에 넣고 `npm run stats -- --human`을 돌린다.

Windows에서 폴더 이름에 한글이 있으면 Node 22.13.1이 `.js`를 읽다 멈추는 것을 겪었다. 영문 폴더에 두면 된다.

## 화면 폭마다 확인한 것

![휴대폰, 태블릿, 컴퓨터 폭의 화면](docs/widths.png)

배포할 때마다 [tests/screen](tests/screen/screen.test.mjs)이 Chrome으로 직접 눌러 보고, 하나라도 걸리면 올리지 않는다.

| 확인한 것 | 결과 |
|---|---|
| 320, 375, 768, 1024, 1280px에서 가로로 넘치는 쪽 | 없음. 쪽 갈래마다 글자가 많은 세 쪽씩 열어 본다 |
| 휴대폰(375px)에서 받는 글꼴 | 첫 화면 184KB, 낱말 쪽 96KB. 쪽에 나오는 글자만 담아 [10분의 1로 줄였다](scripts/fonts.mjs). 말을 넘겨 보거나 고칠 때 새로 나올 글자 181KB는 화면이 뜬 뒤 한가할 때 받는다. 첫 화면이 240KB, 낱말 쪽이 130KB를 넘으면 시험에 걸린다 |
| 글꼴이 0.6초 늦게 올 때 화면이 밀리는 정도(CLS, 375px) | 첫 화면도 낱말 쪽도 0.004 아래. 이 줄만 배포 때마다 재지 않고 손으로 쟀다. 임시 글꼴의 폭과 높이를 본 글꼴과 [같게 해 두었다](src/styles/global.css) |
| 자판만으로 줄 고르기, 고치기, 되돌리기 | 됨 |
| 인터넷이 끊겨도 줄 긋기 | 됨. 글을 보내는 요청 0건 |
| 종이에 찍기 | 줄 그은 글과 지도, 출처만 찍힌다 |
| 자바스크립트를 끈 화면 | 사전, 지도, 숫자는 그대로 읽힌다 |

## 글과 키

- 붙인 글은 브라우저 안에서만 다룬다. 글을 받는 서버가 없다.
- 장부에는 붙인 때, 길이, 그어진 말의 이름만 그 기기에 적는다. 글은 적지 않고, ‘장부 지우기’를 누르면 다 지운다.
- GenRank API 키는 `.env`와 저장소 비밀 값에만 있다. 커밋과 푸시 전에 [검사 스크립트](scripts/check-secrets.mjs)가 돌고, 배포할 때 지난 커밋과 배포 파일을 한 번 더 훑는다.
- 답 원문은 저장소에 올리지 않는다. 세어 낸 숫자와 60자 이하 인용만 싣고, 인용마다 GenRank.com의 그 질문으로 가는 링크를 붙였다.

## 잘못 그은 줄을 찾으면

그은 줄마다, 낱말 쪽마다 ‘GitHub에 알린다’가 있다. 누르면 낱말만 채워진 [이슈](https://github.com/gyulbbe/ai-saturi/issues/new/choose)가 열리고, 붙인 글은 딸려 가지 않는다. [사전](https://gyulbbe.github.io/ai-saturi/word/)에서 찾아 없는 말도 그 자리에서 알린다. 알려 온 말도 똑같이 GenRank.com의 답에서 센다. 사람 글보다 세 배 넘게 잦고 답 100편에 두 편은 넘게 나와야 줄을 긋는다.

## 자료와 도구, AI가 한 일

- AI 답은 [GenRank.com](https://www.genrank.com/ko-kr) 공개 API v2로 받았다.
- 사람 글은 Allen AI가 ODC-BY로 공개한 [mC4](https://huggingface.co/datasets/allenai/c4) 한국어판이다. 원문은 싣지 않는다.
- 글꼴은 본명조(Noto Serif KR), IBM Plex Sans KR, 나눔손글씨 펜을 [Fontsource](https://fontsource.org)로 받는다. 모두 SIL OFL 1.1이다.
- 누리집은 Astro와 Tailwind CSS로 짜고, 공유 그림과 글꼴은 Playwright, sharp, subset-font로 만든다.
- 코드, 사전의 표제어와 뜻풀이, 화면 글은 Claude Code(Claude Opus 5.6)로 썼다. 첫 화면의 예문 다섯 편 가운데 공지, 상품 소개, 메일은 AI 말투가 잘 보이게 지은 글이다. 후기 둘은 메모를 지어내 클로드에게 주고 받은 답([32편](data/written), [24편](data/polish)) 가운데 줄이 잘 걸리는 것으로 골랐고, 첫 후기 끝에 붙은 “더 생생하게 고쳐 드릴게요”라는 한 줄만 뺐다. 숫자는 AI가 지어내지 않고 `scripts/`가 센다. 그림은 모두 코드로 그렸다.
- 코드는 [MIT](LICENSE)로 푼다. 자료와 글꼴의 조건은 [NOTICE](NOTICE)에 있다.

[GenRank.com 개발 공모전 2027](https://www.genrank.com/ko-kr/contest)에 낸 작품이다. 이 README도 같은 빨간 펜을 거쳤다. `npm run check`가 누리집 글과 함께 잰다.
