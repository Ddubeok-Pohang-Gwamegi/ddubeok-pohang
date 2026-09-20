#!/usr/bin/env python3
"""포항 OSM 보행 네트워크의 앱 적용 가능성을 사전 검증한다.

이 스크립트는 런타임에서 OSM API를 호출하지 않는다. Geofabrik PBF를 개발 시
한 번 읽어, 관광지·버스 정류장이 보행 가능 네트워크에 붙는지와 연결성을 측정한다.

실행 예:
  .tools\\osm-venv\\Scripts\\python.exe scripts\\validate-pedestrian-coverage.py \
    C:\\...\\south-korea-latest.osm.pbf
"""

import json
import math
import sys
import argparse
import heapq
from collections import Counter, defaultdict
from pathlib import Path

import osmium

# 포항시 서비스 권역 전체를 여유 있게 감싼 범위. 원본의 다른 지역 노드는 메모리에 넣지 않는다.
MIN_LAT, MAX_LAT = 35.72, 36.32
MIN_LON, MAX_LON = 129.12, 129.62
SNAP_RADIUS_METERS = 150
GRID_SIZE_DEGREES = 0.01
VALIDATION_GRID_ROWS = 3
VALIDATION_GRID_COLUMNS = 3

# `strict`는 보행 시설 또는 보행 허용 태그가 명시된 길만 본다. 실제 서비스 후보
# 그래프의 최소 안전선 검증용이며, 미태그 보도를 누락할 수 있다.
STRICT_HIGHWAYS = {'footway', 'pedestrian', 'steps', 'living_street'}
SIDEWALK_VALUES = {'yes', 'both', 'left', 'right'}

# `permissive`는 주거·생활도로까지 포함한 상한선 비교용이다. 이 결과만으로는
# 생산 그래프 채택을 결정하지 않는다.
PERMISSIVE_HIGHWAYS = {
    'footway', 'pedestrian', 'path', 'steps', 'living_street',
    'residential', 'service', 'unclassified', 'tertiary', 'secondary',
    'primary', 'track', 'road',
}
ALLOWED_FOOT = {'yes', 'designated', 'permissive', 'official'}
PROHIBITED_ACCESS = {
    'no', 'private', 'customers', 'permit', 'destination',
    'delivery', 'agricultural', 'forestry',
}
EXCLUDED_HIGHWAYS = {
    'motorway', 'motorway_link', 'trunk', 'trunk_link',
    'construction', 'proposed', 'raceway', 'bus_guideway',
}
PHYSICAL_BARRIERS = {'wall', 'fence', 'hedge', 'city_wall', 'retaining_wall'}


def haversine_meters(lat_a, lon_a, lat_b, lon_b):
    radius = 6_371_000
    phi_a, phi_b = math.radians(lat_a), math.radians(lat_b)
    delta_phi = math.radians(lat_b - lat_a)
    delta_lambda = math.radians(lon_b - lon_a)
    value = math.sin(delta_phi / 2) ** 2 + math.cos(phi_a) * math.cos(phi_b) * math.sin(delta_lambda / 2) ** 2
    return radius * 2 * math.atan2(math.sqrt(value), math.sqrt(1 - value))


class UnionFind:
    def __init__(self):
        self.parent = []
        self.size = []

    def add(self):
        index = len(self.parent)
        self.parent.append(index)
        self.size.append(1)
        return index

    def find(self, index):
        while self.parent[index] != index:
            self.parent[index] = self.parent[self.parent[index]]
            index = self.parent[index]
        return index

    def union(self, left, right):
        left, right = self.find(left), self.find(right)
        if left == right:
            return
        if self.size[left] < self.size[right]:
            left, right = right, left
        self.parent[right] = left
        self.size[left] += self.size[right]


class PedestrianCoverage(osmium.SimpleHandler):
    def __init__(self, mode):
        super().__init__()
        self.mode = mode
        self.node_index = {}
        self.nodes = []
        self.uf = UnionFind()
        self.way_count = 0
        self.excluded_count = 0
        self.excluded_reasons = Counter()
        self.blocked_node_refs = set()
        self.blocked_barrier_counts = Counter()
        self.blocked_barrier_edge_breaks = 0
        self.highway_counts = Counter()
        self.adjacency = defaultdict(list)
        self.grid = defaultdict(list)

    @staticmethod
    def in_bounds(lat, lon):
        return MIN_LAT <= lat <= MAX_LAT and MIN_LON <= lon <= MAX_LON

    def walkability(self, tags):
        highway = tags.get('highway')
        if highway in EXCLUDED_HIGHWAYS:
            return False, f'highway={highway}'
        foot = tags.get('foot')
        if foot in PROHIBITED_ACCESS:
            return False, f'foot={foot}'
        if foot in ALLOWED_FOOT:
            return True, f'foot={foot}'
        if tags.get('access') in PROHIBITED_ACCESS:
            return False, f'access={tags.get("access")}'
        if self.mode == 'strict':
            return (
                highway in STRICT_HIGHWAYS
                or tags.get('sidewalk') in SIDEWALK_VALUES
                or tags.get('sidewalk:both') in SIDEWALK_VALUES
                or tags.get('sidewalk:left') in SIDEWALK_VALUES
                or tags.get('sidewalk:right') in SIDEWALK_VALUES
            ), 'strict-explicit-pedestrian-facility'
        return highway in PERMISSIVE_HIGHWAYS, 'permissive-general-road'

    def node(self, node):
        tags = node.tags
        foot = tags.get('foot')
        access = tags.get('access')
        barrier = tags.get('barrier')
        reason = None
        if barrier in PHYSICAL_BARRIERS:
            reason = f'barrier={barrier}'
        elif foot in PROHIBITED_ACCESS:
            reason = f'foot={foot}'
        elif access in PROHIBITED_ACCESS:
            reason = f'access={access}'
        if reason:
            self.blocked_node_refs.add(node.id)
            self.blocked_barrier_counts[reason] += 1

    def add_node(self, osm_id, lat, lon):
        existing = self.node_index.get(osm_id)
        if existing is not None:
            return existing
        index = self.uf.add()
        self.node_index[osm_id] = index
        self.nodes.append((lat, lon))
        self.grid[(int(lat / GRID_SIZE_DEGREES), int(lon / GRID_SIZE_DEGREES))].append(index)
        return index

    def way(self, way):
        tags = way.tags
        is_walkable, reason = self.walkability(tags)
        if not is_walkable:
            self.excluded_count += 1
            self.excluded_reasons[reason] += 1
            return
        coordinates = []
        for node in way.nodes:
            if not node.location.valid():
                continue
            lat, lon = node.location.lat, node.location.lon
            if self.in_bounds(lat, lon):
                coordinates.append((node.ref, lat, lon))
        if len(coordinates) < 2:
            return
        self.way_count += 1
        self.highway_counts[tags.get('highway')] += 1
        previous = None
        for osm_id, lat, lon in coordinates:
            if osm_id in self.blocked_node_refs:
                self.blocked_barrier_edge_breaks += 1
                previous = None
                continue
            current = self.add_node(osm_id, lat, lon)
            if previous is not None:
                previous_index, previous_lat, previous_lon = previous
                meters = haversine_meters(previous_lat, previous_lon, lat, lon)
                self.uf.union(previous_index, current)
                foot_oneway = tags.get('oneway:foot')
                if foot_oneway == '-1':
                    self.adjacency[current].append((previous_index, meters))
                else:
                    self.adjacency[previous_index].append((current, meters))
                    if foot_oneway != 'yes':
                        self.adjacency[current].append((previous_index, meters))
            previous = (current, lat, lon)

    def nearest(self, lat, lon):
        row, column = int(lat / GRID_SIZE_DEGREES), int(lon / GRID_SIZE_DEGREES)
        best = None
        for row_offset in range(-2, 3):
            for column_offset in range(-2, 3):
                for index in self.grid.get((row + row_offset, column + column_offset), []):
                    node_lat, node_lon = self.nodes[index]
                    distance = haversine_meters(lat, lon, node_lat, node_lon)
                    if best is None or distance < best[0]:
                        best = (distance, index)
        return best


def load_samples(repo_root):
    spots_path = repo_root / 'src' / 'data' / 'pohang-tour-spots-copy.json'
    transit_path = repo_root / 'public' / 'data' / 'pohang-transit-graph.json'
    spots = json.loads(spots_path.read_text(encoding='utf-8')).get('spots', [])
    transit = json.loads(transit_path.read_text(encoding='utf-8')).get('stops', [])
    samples = []
    for spot in spots:
        lat, lon = spot.get('lat'), spot.get('lng')
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            samples.append(('spot', str(spot.get('name', spot.get('id', '스팟'))), lat, lon))
    for stop in transit:
        if len(stop) >= 5 and isinstance(stop[3], (int, float)) and isinstance(stop[4], (int, float)):
            samples.append(('stop', str(stop[1]), stop[3], stop[4]))
    return samples


def shortest_to_targets(adjacency, source, targets):
    remaining = set(targets)
    distances = {source: 0.0}
    parents = {}
    queue = [(0.0, source)]
    found = {}
    while queue and remaining:
        distance, node = heapq.heappop(queue)
        if distance != distances.get(node):
            continue
        if node in remaining:
            found[node] = distance
            remaining.remove(node)
        for neighbor, edge_meters in adjacency.get(node, []):
            candidate = distance + edge_meters
            if candidate < distances.get(neighbor, math.inf):
                distances[neighbor] = candidate
                parents[neighbor] = node
                heapq.heappush(queue, (candidate, neighbor))
    return found, parents


def percentile(values, fraction):
    if not values:
        return None
    index = min(len(values) - 1, round((len(values) - 1) * fraction))
    return values[index]


def distance_band(meters):
    if meters <= 250:
        return 'short_0_250m'
    if meters <= 1000:
        return 'medium_250m_1km'
    return 'long_1km_2.5km'


def spatial_cell(lat, lon):
    row = min(VALIDATION_GRID_ROWS - 1, max(0, int(
        (lat - MIN_LAT) / (MAX_LAT - MIN_LAT) * VALIDATION_GRID_ROWS
    )))
    column = min(VALIDATION_GRID_COLUMNS - 1, max(0, int(
        (lon - MIN_LON) / (MAX_LON - MIN_LON) * VALIDATION_GRID_COLUMNS
    )))
    return f'r{row}c{column}'


def select_external_validation_samples(routes):
    """공간 격자×거리 구간별 하나씩 고른 결정적 표본. 서비스 로직에는 쓰지 않는다."""
    groups = defaultdict(list)
    for route in routes:
        # 실제 도로로 이어지지 않은 긴 endpoint snap은 외부 비교도 원인을 흐린다.
        if route['maxSnapMeters'] > 50:
            continue
        key = (spatial_cell(route['spotLat'], route['spotLng']), distance_band(route['directMeters']))
        groups[key].append(route)

    selected = []
    for key in sorted(groups):
        selected.extend(sorted(
            groups[key],
            key=lambda route: (route['maxSnapMeters'], route['spot'], route['stop']),
        )[:2])
    return selected


def route_audit(handler, samples):
    spots = [sample for sample in samples if sample[0] == 'spot']
    stops = [sample for sample in samples if sample[0] == 'stop']
    snapped_stops = []
    for _, name, lat, lon in stops:
        nearest = handler.nearest(lat, lon)
        if nearest is None or nearest[0] > SNAP_RADIUS_METERS:
            continue
        snap_meters, node = nearest
        snapped_stops.append((name, lat, lon, snap_meters, node, handler.uf.find(node)))

    routes = []
    no_route = []
    for _, spot_name, spot_lat, spot_lon in spots:
        nearest = handler.nearest(spot_lat, spot_lon)
        if nearest is None or nearest[0] > SNAP_RADIUS_METERS:
            no_route.append({'spot': spot_name, 'reason': 'spot-snap-failed'})
            continue
        spot_snap_meters, source_node = nearest
        source_component = handler.uf.find(source_node)

        candidates = []
        for stop_name, stop_lat, stop_lon, stop_snap_meters, target_node, stop_component in snapped_stops:
            if stop_component != source_component:
                continue
            direct_meters = haversine_meters(spot_lat, spot_lon, stop_lat, stop_lon)
            if direct_meters <= 2500:
                candidates.append((direct_meters, stop_name, stop_lat, stop_lon, stop_snap_meters, target_node))
        candidates.sort(key=lambda entry: entry[0])
        candidates = candidates[:12]
        if not candidates:
            no_route.append({'spot': spot_name, 'reason': 'no-stop-within-2.5km-on-same-component'})
            continue

        target_nodes = {entry[5] for entry in candidates}
        found, parents = shortest_to_targets(handler.adjacency, source_node, target_nodes)
        options = []
        for direct_meters, stop_name, stop_lat, stop_lon, stop_snap_meters, target_node in candidates:
            graph_meters = found.get(target_node)
            if graph_meters is None:
                continue
            total_meters = spot_snap_meters + graph_meters + stop_snap_meters
            options.append((total_meters, direct_meters, stop_name, stop_lat, stop_lon, stop_snap_meters, target_node))
        if not options:
            no_route.append({'spot': spot_name, 'reason': 'no-connected-stop-path'})
            continue

        total_meters, direct_meters, stop_name, stop_lat, stop_lon, stop_snap_meters, target_node = min(options)
        path_nodes = [target_node]
        while path_nodes[-1] != source_node and path_nodes[-1] in parents:
            path_nodes.append(parents[path_nodes[-1]])
        path_nodes.reverse()
        ratio = total_meters / direct_meters if direct_meters > 0 else 1
        routes.append({
            'spot': spot_name,
            'stop': stop_name,
            'spotLat': spot_lat,
            'spotLng': spot_lon,
            'stopLat': stop_lat,
            'stopLng': stop_lon,
            'directMeters': round(direct_meters),
            'routeMeters': round(total_meters),
            'detourRatio': round(ratio, 3),
            'spotSnapMeters': round(spot_snap_meters),
            'stopSnapMeters': round(stop_snap_meters),
            'pathNodeCount': len(path_nodes),
            'maxSnapMeters': round(max(spot_snap_meters, stop_snap_meters)),
            'extraMetersVsDirect': round(total_meters - direct_meters),
            'invalidGeometry': ratio < 0.99,
            # 검증용 내부 값이다. 최종 리포트에는 외부 라우터 비교 표본에만 포함한다.
            '_pathCoordinates': [
                [handler.nodes[node][1], handler.nodes[node][0]]
                for node in path_nodes
            ],
        })

    ratios = sorted(route['detourRatio'] for route in routes)
    largest_detours = sorted(routes, key=lambda route: route['detourRatio'], reverse=True)
    invalid_geometry = [route for route in routes if route['invalidGeometry']]
    external_samples = select_external_validation_samples(routes)
    def public_route(route, include_path=False):
        result = {key: value for key, value in route.items() if key != '_pathCoordinates'}
        if include_path:
            result['localPathCoordinates'] = route['_pathCoordinates']
        return result
    snap_threshold_counts = {
        str(threshold): len([
            route for route in routes if route['maxSnapMeters'] <= threshold
        ])
        for threshold in (10, 20, 30, 50, 75, 100, 150)
    }
    return {
        'eligibleSpots': len(spots),
        'actualRoutesFound': len(routes),
        'actualRouteRate': round(len(routes) / len(spots), 4) if spots else 0,
        'detourRatio': {
            'p50': percentile(ratios, 0.50),
            'p90': percentile(ratios, 0.90),
            'max': ratios[-1] if ratios else None,
        },
        'invalidGeometryCount': len(invalid_geometry),
        'invalidGeometryExamples': [public_route(route) for route in invalid_geometry[:30]],
        'routesByMaxEndpointSnapMeters': snap_threshold_counts,
        'largestDetourExamples': [public_route(route) for route in largest_detours[:30]],
        'noRouteCount': len(no_route),
        'noRouteReasons': dict(Counter(entry['reason'] for entry in no_route)),
        'noRouteExamples': no_route[:30],
        'routeExamples': [public_route(route) for route in routes[::max(1, len(routes) // 20)][:20]],
        'externalValidationSample': {
            'selectionRule': '3x3 spatial grid x three direct-distance bands; max endpoint snap <= 50m; deterministic first two per stratum',
            'count': len(external_samples),
            'routes': [public_route(route, include_path=True) for route in external_samples],
        },
    }


def main():
    parser = argparse.ArgumentParser(description='포항 OSM 보행 네트워크 커버리지를 검증합니다.')
    parser.add_argument('pbf', help='Geofabrik South Korea PBF 경로')
    parser.add_argument('--mode', choices=('strict', 'permissive'), default='strict', help='strict: 명시 보행 태그만, permissive: 생활도로 포함')
    args = parser.parse_args()
    source = Path(args.pbf)
    if not source.is_file():
        raise SystemExit(f'PBF 파일을 찾을 수 없습니다: {source}')
    repo_root = Path(__file__).resolve().parent.parent
    handler = PedestrianCoverage(args.mode)
    handler.apply_file(str(source), locations=True)

    samples = load_samples(repo_root)
    results = defaultdict(list)
    component_sizes = Counter(handler.uf.find(index) for index in range(len(handler.nodes)))
    largest_component = max(component_sizes, key=component_sizes.get) if component_sizes else None
    for kind, name, lat, lon in samples:
        nearest = handler.nearest(lat, lon)
        if nearest is None:
            results[kind].append({'name': name, 'distanceMeters': None, 'connectedToMain': False})
            continue
        distance, index = nearest
        results[kind].append({
            'name': name,
            'distanceMeters': round(distance),
            'connectedToMain': handler.uf.find(index) == largest_component,
        })

    def summary(entries):
        covered = [entry for entry in entries if entry['distanceMeters'] is not None and entry['distanceMeters'] <= SNAP_RADIUS_METERS]
        main_connected = [entry for entry in covered if entry['connectedToMain']]
        return {
            'total': len(entries),
            'within150m': len(covered),
            'within150mRate': round(len(covered) / len(entries), 4) if entries else 0,
            'within150mAndMainComponent': len(main_connected),
            'missingExamples': [entry for entry in entries if entry['distanceMeters'] is None or entry['distanceMeters'] > SNAP_RADIUS_METERS][:20],
        }

    report = {
        'source': str(source),
        'mode': args.mode,
        'bounds': {'minLat': MIN_LAT, 'maxLat': MAX_LAT, 'minLon': MIN_LON, 'maxLon': MAX_LON},
        'snapRadiusMeters': SNAP_RADIUS_METERS,
        'network': {
            'wayCount': handler.way_count,
            'nodeCount': len(handler.nodes),
            'edgeCountApprox': sum(component_sizes.values()) - len(component_sizes),
            'componentCount': len(component_sizes),
            'largestComponentNodes': component_sizes[largest_component] if largest_component is not None else 0,
            'highwayCounts': dict(handler.highway_counts),
            'excludedWayReasons': dict(handler.excluded_reasons),
            'blockedBarrierNodes': dict(handler.blocked_barrier_counts),
            'blockedBarrierEdgeBreaks': handler.blocked_barrier_edge_breaks,
        },
        'coverage': {
            'spots': summary(results['spot']),
            'stops': summary(results['stop']),
        },
    }
    if largest_component is not None:
        report['routeAudit'] = route_audit(handler, samples)
    output_dir = repo_root / 'scripts' / 'out'
    output_dir.mkdir(parents=True, exist_ok=True)
    output = output_dir / f'pohang-pedestrian-coverage-{args.mode}.json'
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f'리포트: {output}')


if __name__ == '__main__':
    main()
