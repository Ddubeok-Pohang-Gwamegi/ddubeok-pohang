import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBackOr } from '../lib/navigation';
import { ArrowLeft } from 'lucide-react';
import './ProfileSubPage.css';

function Notifications() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState({
    appPush: true,
    newCourse: true,
    travelTip: false,
    marketing: false,
  });

  const toggle = (key) => {
    setSettings((p) => ({ ...p, [key]: !p[key] }));
  };

  const items = [
    {
      key: 'appPush',
      label: '앱 푸시 알림',
      desc: '모든 앱 알림을 on/off합니다',
      category: '알림 설정',
    },
    {
      key: 'newCourse',
      label: '새 코스 추천',
      desc: '맞춤 코스가 업데이트되면 알림',
      category: null,
    },
    {
      key: 'travelTip',
      label: '여행 꿀팁',
      desc: '포항 여행 팁과 계절 정보 알림',
      category: null,
    },
    {
      key: 'marketing',
      label: '이벤트 및 마케팅',
      desc: '프로모션, 이벤트 정보 수신',
      category: '마케팅',
    },
  ];

  let lastCategory = null;

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => goBackOr(navigate, '/profile')}>
          <ArrowLeft size={22} />
        </button>
        <h1>알림 설정</h1>
        <div />
      </div>

      <div className="sub-content">
        {items.map((item) => {
          const showCategory = item.category && item.category !== lastCategory;
          lastCategory = item.category ?? lastCategory;
          return (
            <div key={item.key}>
              {showCategory && (
                <p className="notif-category">{item.category}</p>
              )}
              <div
                className={`notif-row ${item.key === 'appPush' ? 'master-toggle' : ''}`}
              >
                <div className="notif-text">
                  <p className="notif-label">{item.label}</p>
                  <p className="notif-desc">{item.desc}</p>
                </div>
                <button
                  className={`toggle-switch ${settings[item.key] ? 'on' : ''}`}
                  onClick={() => toggle(item.key)}
                  aria-label={item.label}
                >
                  <div className="toggle-thumb" />
                </button>
              </div>
            </div>
          );
        })}

        <p className="notif-footer">
          알림 설정은 기기 설정에서도 변경할 수 있습니다.
        </p>
      </div>
    </div>
  );
}

export default Notifications;
