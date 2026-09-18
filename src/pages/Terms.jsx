import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import './ProfileSubPage.css';

const TERMS = [
  {
    id: 'service',
    title: '서비스 이용약관',
    required: true,
    content: `제1조 (목적)\n이 약관은 뚜벅포항 서비스(이하 "서비스")의 이용 조건 및 절차, 회사와 이용자의 권리·의무 및 책임 사항을 규정함을 목적으로 합니다.\n\n제2조 (정의)\n"서비스"란 회사가 제공하는 뚜벅이 여행 코스 추천 서비스를 의미합니다.\n\n[이하 실제 약관 내용으로 대체 예정]`,
  },
  {
    id: 'privacy',
    title: '개인정보처리방침',
    required: true,
    content: `뚜벅포항은 이용자의 개인정보를 중요시하며, 정보통신망 이용촉진 및 정보보호에 관한 법률을 준수합니다.\n\n1. 수집하는 개인정보 항목\n이메일, 닉네임, 서비스 이용 기록 등\n\n[이하 실제 방침으로 대체 예정]`,
  },
  {
    id: 'location',
    title: '위치정보 이용약관',
    required: false,
    content: `위치정보는 현재 위치 표시, 주변 스팟 안내, 이동 경로상의 방문 인증 후보 확인에 활용됩니다.

스팟 발견 기능은 로그인 사용자가 지도에서 직접 시작한 동안에만 위치를 수집합니다. 인증 검증을 위해 위도·경도, 정확도, 관측 시각 등의 원시 위치 기록을 서버에 임시 저장할 수 있으며, 인증 완료 후 삭제하거나 완료되지 않은 세션은 최대 24시간 보관합니다.

장기 보관하는 정보는 인증된 스팟, 인증 시각, 최소 검증 정보와 지급된 경험치 내역입니다. 사용자는 지도에서 언제든 스팟 발견을 중지할 수 있습니다. 브라우저의 백그라운드 또는 화면 잠금 상태에서는 위치 수집이 지속되지 않을 수 있습니다.

[이하 실제 약관으로 대체 예정]`,
  },
  {
    id: 'photo-sources',
    title: '관광정보 및 사진 출처',
    required: false,
    content: `서비스에 표시되는 관광지 정보와 사진은 한국관광공사가 제공하는 공공데이터를 활용합니다.

제공기관: 한국관광공사
이용 서비스: 국문 관광정보 서비스(KorService2), 관광사진 정보 서비스(PhotoGalleryService1·포토코리아)
적용 라이선스: 공공누리 제1유형·제3유형·제4유형 등 각 사진에 표시된 이용조건

국문 관광정보 서비스는 저작권 등에 구애 없이 활용 가능한 정보만 선별해 제공하며, 사진은 API 응답의 저작권 구분값을 따릅니다. 공공누리 제1유형 사진은 출처를 표시하여 이용합니다. 제3유형·제4유형 사진은 잘라내기나 보정 없이 원본 비율 전체가 보이도록 표시하며, 제4유형은 비영리 목적으로만 이용합니다. 사진의 저작권은 해당 제공기관 또는 저작권자에게 있습니다.

국문 관광정보 서비스
https://www.data.go.kr/data/15101578/openapi.do

관광사진 정보 서비스
https://www.data.go.kr/data/15101914/openapi.do

사방기념관(사방기념공원) — 한국관광공사, 공공누리 제1유형

포항 달전재사와 하학재(대표 이미지: 포항 달전재사) — 국가유산청 국가유산포털, 공공데이터 이용허락범위 제한 없음
https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=24%2C01430000%2C37
https://www.data.go.kr/data/3070426/openapi.do

공공누리 이용조건
https://www.kogl.or.kr/info/userGuide.do

해상스카이워크 — 김영수, 경상북도 포항시, 공공누리 제4유형
https://www.kogl.or.kr/recommend/recommendDivView.do?oc=&recommendIdx=98350&division=img

포항철길숲·포항철길숲/활력의길 — 오주삼, 경상북도 포항시, 공공누리 제4유형
https://www.kogl.or.kr/recommend/recommendDivView.do?oc=&recommendIdx=88247&division=img

구룡포시장(대표 이미지: 구룡포 대게 및 과메기 상가거리) — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=879&manage_idx=7

포항운하관 — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=907&manage_idx=7

양포항복합공원(해안공원·양포항 전경) — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=889&manage_idx=7
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=888&manage_idx=7

독수리바위 — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=873&manage_idx=7

죽도시장 — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=912&manage_idx=7

오어사 — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=904&manage_idx=7

호미반도해안둘레길/2코스(해안둘레길 일목) — 김진권, 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=1408&manage_idx=7

곤륜산(곤륜산에서 바라보는 어촌의 저녁) — 황보달, 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=2566&manage_idx=7

환호공원/식물원(환호공원 항공 전경) — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=846&manage_idx=7

포항영일신항만/일반부두(영일만신항 전체 전경) — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=917&manage_idx=7

모포방파제(모포해안 전경) — 경상북도 포항시, 공공누리 출처표시
https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=886&manage_idx=7

일부 사진은 Wikimedia Commons에서 개별 파일의 장소와 라이선스를 확인한 후 사용합니다. 화면 비율에 맞춘 크기 조정·잘라내기가 적용될 수 있습니다.

영일대해수욕장 — Choi2451, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Yeongildae_Beach_at_night_on_March_2nd,_2019.jpg

송도해수욕장 — Narnars0, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:POSCO.jpg

영일민속박물관 — 문화포털, CC BY 4.0
https://commons.wikimedia.org/wiki/File:%EC%98%81%EC%9D%BC%EB%AF%BC%EC%86%8D%EB%B0%95%EB%AC%BC%EA%B4%80.jpg

영일대공원 — Choi2451, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Yeongildae_Pavilion_on_September_19th,_2016.jpg

환호공원/스페이스워크 — Fixateur, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:SpaceWalk_(walkable_sculpture,_Pohang_2021)_Mutter_Genth_01.jpg

상생의손 — Lswhandsome, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Pohang_Homigot2.jpg

포항시외버스터미널 — SuperSean219, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Pohang_Bus_Terminal.jpg

포항고속버스터미널 — 커뷰, CC BY 3.0
https://commons.wikimedia.org/wiki/File:Pohang_express_bus_terminal_20170429.jpg

영일만항 — Wtbnt, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Pohang_Yeongil_New_Port_View1.jpg

포항영일신항만 — Wtbnt, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Pohang_Yeongil_New_Port_Gate.png

영일대전망대 — Choi2451, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Yeongildae_Pavilion_on_September_19th,_2016.jpg

국립등대박물관 — Paul Bailey, CC BY-SA 2.0
https://commons.wikimedia.org/wiki/File:Marine_Museum_Homigot.jpg

보경사12폭포 — Heather Carreiro, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Waterfalls_in_South_Korea.jpg

포항역 — 안우석, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Pohang_Station_20150505_121051.jpg

포항경주공항 — nsq, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Pohang_Airport_20090502.jpg

포항운하 — Dlcl5213, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Pohang_canal.jpg

화진해수욕장 — Choi2451, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Hwajin_Beach,_Pohang.jpg

죽천해수욕장 — Roadgo, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Pohang_Jukcheon_Beach.jpg

죽도어시장 — Cramk777, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:%EC%A3%BD%EB%8F%84%EC%96%B4%EC%8B%9C%EC%9E%A5%EB%82%B4%EB%B6%80181115.jpg

포항 흥해향교 이팝나무 군락 — 국가유산청(구 문화재청), 공공누리 제1유형
https://commons.wikimedia.org/wiki/File:%ED%8F%AC%ED%95%AD_%ED%9D%A5%ED%95%B4%ED%96%A5%EA%B5%90_%EC%9D%B4%ED%8C%9D%EB%82%98%EB%AC%B4_%EA%B5%B0%EB%9D%BD.jpg

구룡포 일본인 가옥거리 — Mobius6, CC BY 4.0
https://commons.wikimedia.org/wiki/File:Guryongpo_Japanese_House_Street_20240113_001.jpg

Creative Commons 라이선스
https://creativecommons.org/share-your-work/cclicenses/`,
  },
  {
    id: 'marketing',
    title: '마케팅 정보 수신 동의',
    required: false,
    content: `이벤트, 할인 등 마케팅 정보를 이메일 또는 앱 푸시로 받는 것에 동의합니다.`,
  },
];

function Terms() {
  const navigate = useNavigate();
  const [openId, setOpenId] = useState(null);

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>약관 및 개인정보</h1>
        <div />
      </div>

      <div className="sub-content">
        <p className="sub-page-desc">
          서비스 이용과 관련된 약관 및 개인정보처리방침입니다.
        </p>
        <div className="terms-list">
          {TERMS.map((term) => (
            <div key={term.id} className="terms-item">
              <button
                className="terms-header"
                onClick={() => setOpenId(openId === term.id ? null : term.id)}
              >
                <div className="terms-title-row">
                  <span className="terms-title">{term.title}</span>
                  {term.required && (
                    <span className="terms-required">필수</span>
                  )}
                  {!term.required && (
                    <span className="terms-optional">선택</span>
                  )}
                </div>
                <ChevronDown
                  size={18}
                  className={`terms-chevron ${openId === term.id ? 'open' : ''}`}
                />
              </button>
              {openId === term.id && (
                <div className="terms-content">
                  <p>{term.content}</p>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="terms-updated">최종 업데이트: 2026년 9월 18일</p>
      </div>
    </div>
  );
}

export default Terms;
