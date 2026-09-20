// Component render smoke checks, without a browser, network or Supabase credentials.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const server = await createServer({
  configFile: false,
  envDir: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
});
try {
  const { AuthProvider } = await server.ssrLoadModule('/src/state/AuthProvider.jsx');
  const { PreferencesProvider } = await server.ssrLoadModule('/src/state/PreferencesProvider.jsx');
  const render = async (page) => {
    const { default: Page } = await server.ssrLoadModule(`/src/pages/${page}.jsx`);
    return renderToStaticMarkup(createElement(MemoryRouter, {},
      createElement(AuthProvider, {}, createElement(PreferencesProvider, {}, createElement(Page)))));
  };
  const style = await render('TravelStyle');
  assert.match(style, /여행 스타일 설정/);
  assert.match(style, /이 브라우저에 저장됩니다/);
  assert.match(style, /<fieldset/);
  const conditions = await render('Conditions');
  assert.match(conditions, /여행 시간이 얼마나 되나요/);
  assert.match(conditions, /wizard-content-wrapper/);
  assert.match(await render('ProfileEdit'), /로그인 후 프로필을 수정/);
  const account = await render('AccountSettings');
  assert.match(account, /비회원 데이터 초기화/);
  assert.doesNotMatch(account, /계정 탈퇴/);
  const help = await render('Help');
  assert.match(help, /이 기기에 저장할 수 있어요/);
  assert.doesNotMatch(help, /별점 남기기|1:1 문의하기/);
  const terms = await render('Terms');
  assert.match(terms, /서비스 이용약관/);
  assert.match(terms, /개인정보처리방침/);
  assert.match(terms, /위치정보 이용약관/);
  assert.match(terms, /공모전 제출용 프로토타입/);
  assert.match(terms, /정식 운영 전 보완/);
  assert.doesNotMatch(terms, /검토 중인 초안|실제 내용으로 대체 예정/);
  assert.doesNotMatch(terms, /마케팅 정보 수신 동의|terms-required/);
  const legalDocuments = await server.ssrLoadModule('/src/content/legalDocuments.js');
  assert.match(legalDocuments.SERVICE_TERMS, /경험치와 레벨/);
  assert.match(legalDocuments.PRIVACY_POLICY, /스팟 발견과 방문 인증/);
  assert.match(legalDocuments.LOCATION_TERMS, /완료되지 않은 세션은 최대 24시간/);
  console.log('PASS: guest style, conditions, profile guard, reset menu, help and legal documents render (no browser/DB verification).');
} finally {
  await server.close();
}
