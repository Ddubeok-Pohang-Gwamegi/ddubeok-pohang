import { createContext, useContext } from 'react';

export const SpotDiscoveryContext = createContext(null);

export function useSpotDiscovery() {
  const context = useContext(SpotDiscoveryContext);
  if (!context) throw new Error('useSpotDiscovery는 SpotDiscoveryProvider 안에서만 사용할 수 있습니다.');
  return context;
}
