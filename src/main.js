// 엘리멘탈 턴즈 — 시작점.
// 지금은 전투 화면 하나뿐이라 바로 띄운다. 타이틀·보상·결과 화면 전환은 M4에서 여기에 넣는다.
// three.js는 index.html에서 vendor/three.min.js(r128)로 먼저 불러온 전역 THREE를 쓴다.

import { startApp } from './app.js';

startApp(document.getElementById('frame'));
