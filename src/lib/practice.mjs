// 연습 주소(/?try=clean)로 열 때 교정지에 놓을 글. 빈 결과를 일부러 만들어 보는 데 쓴다.

/** 말하듯이 지은 글. 44어절이고 사전에 있는 AI 말투가 없다. */
const clean = `어제 퇴근하고 동생이랑 김장을 했는데, 배추 스무 포기가 이렇게 많은 줄 몰랐어요. 절이는 데만 네 시간이 걸렸고 고무장갑은 두 켤레나 찢어졌네요. 엄마는 옆에서 계속 웃기만 하시더라고요. 그래도 갓 버무린 김치에 수육 한 점 얹어 먹으니까 피곤한 게 싹 가셨어요. 내년에는 그냥 조금만 사 먹을래요.`;

export const papers = {
  empty: "",
  foreign: "We were in line for forty minutes, but the soup was still hot when it reached our table.",
  long: clean.repeat(Math.ceil(24000 / clean.length)).slice(0, 24000),
  clean,
  // 새 주에는 답에 나온 말이 달라진다. 교정 책상이 낱말을 받은 뒤에 겹치는 말을 마저 빼고 대 본다.
  apart: "퇴근하고 동생이랑 김장했네요. 배추 절이다가 고무장갑도 찢어먹었고요. 엄마는 깔깔 웃기만 하시더라고요. 갓 버무린 김치에 수육 얹어 먹으니까 피곤이 싹 가셨어요.",
};
