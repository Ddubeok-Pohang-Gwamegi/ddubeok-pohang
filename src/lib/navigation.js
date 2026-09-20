/** 앱 안에서 쌓인 이력이 있을 때만 뒤로 가고, 직접 URL 진입은 안전한 화면으로 보낸다. */
export function goBackOr(navigate, fallbackPath) {
  const historyIndex = window.history.state?.idx;
  if (Number.isInteger(historyIndex) && historyIndex > 0) {
    navigate(-1);
    return;
  }
  navigate(fallbackPath, { replace: true });
}
