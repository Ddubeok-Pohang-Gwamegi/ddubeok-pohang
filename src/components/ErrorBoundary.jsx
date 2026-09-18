import { Component } from 'react';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }

    return null;
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    reportOperationalEvent(OPERATIONAL_EVENTS.APP_RENDER_FAILED);
    console.error('App render failed', error, errorInfo);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            padding: '80px 24px 120px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'column',
            gap: 12,
            textAlign: 'center',
            background: '#fff',
          }}
        >
          <h1 style={{ fontSize: '1.35rem', fontWeight: 900, color: '#1e293b' }}>
            화면을 불러오지 못했습니다
          </h1>
          <p style={{ color: '#64748b', lineHeight: 1.6 }}>
            잠시 후 다시 시도하거나 지도로 돌아가 주세요.
          </p>
          <a
            href="/map"
            style={{
              marginTop: 10,
              padding: '13px 18px',
              borderRadius: 12,
              background: '#0055d4',
              color: '#fff',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            지도로 돌아가기
          </a>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
