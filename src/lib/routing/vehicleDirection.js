/**
 * 선택 경로에서 실제로 승차 정류장 쪽으로 접근 중인 차량만 남긴다.
 *
 * 같은 routeId가 상·하행을 함께 가리키는 노선이 있으므로 routeId만 비교하면
 * 반대편 차량까지 지도에 표시된다. 차량의 현재 정류소 ID가 선택된 패턴에 있고,
 * 그 위치가 승차 정류장보다 앞(또는 승차 정류장 자체)일 때만 탈 수 있는 방향이다.
 */
export function filterApproachingVehicles(vehicles, plan, graph) {
  if (!Array.isArray(vehicles) || !plan || !graph) return [];

  const legs = (plan.legs ?? [])
    .filter((leg) => leg.mode === 'bus' && leg.routeId)
    .map((leg) => {
      const pattern = graph.routes?.[leg.routeIndex]?.patterns?.[leg.patternIndex];
      if (!pattern || !Number.isInteger(leg.boardSeq)) return null;
      const sequenceByStopId = new Map(
        pattern.stopIdx.map((stopIndex, sequence) => [graph.stops?.[stopIndex]?.stopId, sequence]),
      );
      return { routeId: leg.routeId, boardSeq: leg.boardSeq, sequenceByStopId };
    })
    .filter(Boolean);

  return vehicles.filter((vehicle) => legs.some((leg) => {
    if (vehicle.routeId !== leg.routeId || !vehicle.stopId) return false;
    const vehicleSeq = leg.sequenceByStopId.get(vehicle.stopId);
    return Number.isInteger(vehicleSeq) && vehicleSeq <= leg.boardSeq;
  }));
}
