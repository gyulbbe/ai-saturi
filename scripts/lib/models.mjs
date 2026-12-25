// 섬과 옛 모델. GenRank 가 재 온 모델에 사람이 부르는 이름을 붙인다. 이것을 적은 뒤에 바뀐 모델은 data/models.json 에 있다.

export const LANDS = [
  { id: "chatgpt", name: "챗GPT", model: "GPT-6 Luna", mark: "●", particle: "챗GPT는" },
  { id: "claude", name: "클로드", model: "Claude Haiku 5.5", mark: "▲", particle: "클로드는" },
  { id: "gemini", name: "제미나이", model: "Gemini 3.5 Flash-Lite", mark: "■", particle: "제미나이는" },
  { id: "google", name: "구글 AI 개요", model: "Google AI Overview", mark: "□", particle: "구글 AI 개요는" },
  { id: "naver-tab", name: "네이버 AI탭", model: "Naver AI Mode", mark: "△", particle: "네이버 AI탭은" },
  { id: "naver-brief", name: "네이버 AI 브리핑", model: "Naver AI Overview", mark: "○", particle: "네이버 AI 브리핑은" },
];

/** 이제 재지 않는 옛 모델. successor 는 같은 회사의 지금 모델이다. */
export const RETIRED = [
  { id: "gpt-5-4", name: "GPT-5.4 mini", successor: "chatgpt" },
  { id: "gpt-5-6", name: "GPT-5.6 Luna", successor: "chatgpt" },
  { id: "claude-4-5", name: "Claude Haiku 4.5", successor: "claude" },
  { id: "claude-5", name: "Claude Sonnet 5", successor: "claude" },
  { id: "gemini-3", name: "Gemini 3 Flash", successor: "gemini" },
  { id: "gemini-3-1", name: "Gemini 3.1 Flash Lite", successor: "gemini" },
  { id: "gemini-3-7", name: "Gemini 3.7 Flash", successor: "gemini" },
  { id: "gemini-3-6", name: "Gemini 3.6 Flash", successor: "gemini" },
  { id: "google-mode", name: "Google AI Mode", successor: "google" },
  { id: "copilot", name: "MS Copilot", successor: null },
  { id: "sonar", name: "Perplexity Sonar", successor: null },
  { id: "grok", name: "Grok 4.3", successor: null },
  { id: "meta", name: "Muse Spark 1.3", successor: null },
];
