#!/usr/bin/env python3
"""OSM 후보망을 앱 결과에 반영하지 않는 6,240건 shadow 검증용 lookup으로 만든다."""

import argparse
import heapq
import importlib.util
import json
import math
from pathlib import Path


def load_coverage_module(script_dir):
    path = script_dir / 'validate-pedestrian-coverage.py'
    spec = importlib.util.spec_from_file_location('pedestrian_coverage', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def coordinate_key(lat, lon):
    return f'{float(lat):.6f}:{float(lon):.6f}'


def select_spread(points, count, distance):
    """결과를 보고 고르지 않는 결정적 farthest-point 표본."""
    ordered = sorted(points, key=lambda point: (point['lat'], point['lng'], point['name']))
    selected = [ordered[0]]
    remaining = ordered[1:]
    while remaining and len(selected) < count:
        choice = max(
            remaining,
            key=lambda point: (
                min(distance(point['lat'], point['lng'], other['lat'], other['lng']) for other in selected),
                point['name'],
            ),
        )
        selected.append(choice)
        remaining.remove(choice)
    return selected


def shortest_to_targets(adjacency, source, targets, cutoff=None):
    remaining = set(targets)
    distances = {source: 0.0}
    parents = {source: None}
    queue = [(0.0, source)]
    found = {}
    while queue and remaining:
        current_meters, node = heapq.heappop(queue)
        if current_meters != distances.get(node):
            continue
        if cutoff is not None and current_meters > cutoff:
            break
        if node in remaining:
            found[node] = current_meters
            remaining.remove(node)
        for neighbor, edge_meters in adjacency.get(node, []):
            candidate = current_meters + edge_meters
            if cutoff is not None and candidate > cutoff:
                continue
            if candidate < distances.get(neighbor, math.inf):
                distances[neighbor] = candidate
                parents[neighbor] = node
                heapq.heappush(queue, (candidate, neighbor))
    return found, parents


def main():
    parser = argparse.ArgumentParser(description='OSM 보행 거리 lookup 생성 (검증 전용)')
    parser.add_argument('pbf', help='Geofabrik South Korea PBF 경로')
    parser.add_argument('--place-limit', type=int, default=40,
                        help='대상 장소 수. 0이면 전체 장소를 사용한다 (기본: 40)')
    parser.add_argument('--output', default='pedestrian-shadow-lookup.json',
                        help='scripts/out 아래에 저장할 파일명')
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    coverage = load_coverage_module(repo_root / 'scripts')
    handler = coverage.PedestrianCoverage('permissive')
    handler.apply_file(args.pbf, locations=True)

    spot_payload = json.loads((repo_root / 'src/data/pohang-tour-spots-copy.json').read_text(encoding='utf-8'))
    spots = [
        {
            'id': str(spot.get('id', spot.get('contentId', ''))),
            'name': str(spot.get('name', '스팟')),
            'lat': spot['lat'],
            'lng': spot['lng'],
            'kind': 'spot',
        }
        for spot in spot_payload.get('spots', [])
        if isinstance(spot.get('lat'), (int, float)) and isinstance(spot.get('lng'), (int, float))
    ]
    if args.place_limit == 0:
        places = sorted(spots, key=lambda point: (point['lat'], point['lng'], point['name']))
    else:
        places = select_spread(spots, min(args.place_limit, len(spots)), coverage.haversine_meters)

    transit = json.loads((repo_root / 'public/data/pohang-transit-graph.json').read_text(encoding='utf-8'))
    stops = [
        {
            'id': str(stop[0]),
            'name': str(stop[1]),
            'lat': stop[3],
            'lng': stop[4],
            'kind': 'stop',
        }
        for stop in transit.get('stops', [])
        if len(stop) >= 5 and isinstance(stop[3], (int, float)) and isinstance(stop[4], (int, float))
    ]

    endpoints = places + stops
    snapped = {}
    for endpoint in endpoints:
        nearest = handler.nearest(endpoint['lat'], endpoint['lng'])
        if nearest is not None and nearest[0] <= 50:
            snapped[coordinate_key(endpoint['lat'], endpoint['lng'])] = {
                'meters': nearest[0],
                'node': nearest[1],
            }

    targets_by_source = {}
    def add_pair(source, target):
        source_key = coordinate_key(source['lat'], source['lng'])
        target_key = coordinate_key(target['lat'], target['lng'])
        if source_key in snapped and target_key in snapped and source_key != target_key:
            targets_by_source.setdefault(source_key, {})[target_key] = target

    for source in places:
        source_key = coordinate_key(source['lat'], source['lng'])
        for target in stops:
            if coverage.haversine_meters(source['lat'], source['lng'], target['lat'], target['lng']) <= 900:
                add_pair(source, target)

    for source in stops:
        for target in places:
            if coverage.haversine_meters(source['lat'], source['lng'], target['lat'], target['lng']) <= 2500:
                add_pair(source, target)
        for target in stops:
            if source['id'] != target['id'] and coverage.haversine_meters(
                source['lat'], source['lng'], target['lat'], target['lng']
            ) <= 400:
                add_pair(source, target)

    pairs = []
    source_items = list(targets_by_source.items())
    for index, (source_key, target_map) in enumerate(source_items, start=1):
        source_snap = snapped[source_key]
        node_to_keys = {}
        for target_key in target_map:
            node_to_keys.setdefault(snapped[target_key]['node'], []).append(target_key)
        found, parents = shortest_to_targets(handler.adjacency, source_snap['node'], node_to_keys, 2700)
        source_lat, source_lng = map(float, source_key.split(':'))
        for target_node, graph_meters in found.items():
            for target_key in node_to_keys[target_node]:
                target_snap = snapped[target_key]
                meters = round(source_snap['meters'] + graph_meters + target_snap['meters'])
                path_nodes = []
                current = target_node
                while current is not None:
                    path_nodes.append(current)
                    current = parents.get(current)
                path_nodes.reverse()
                coordinates = [[handler.nodes[node][0], handler.nodes[node][1]] for node in path_nodes]
                target_lat, target_lng = map(float, target_key.split(':'))
                coordinates.insert(0, [source_lat, source_lng])
                coordinates.append([target_lat, target_lng])
                pairs.append([source_key, target_key, meters, coordinates])
        if index % 200 == 0:
            print(f'lookup sources {index}/{len(source_items)}')

    output = {
        'version': 1,
        'mode': 'shadow',
        'snapMaxMeters': 50,
        'places': places,
        'pairs': pairs,
        'stats': {
            'placeCount': len(places),
            'stopCount': len(stops),
            'snappedEndpointCount': len(snapped),
            'sourceCount': len(source_items),
            'resolvedPairCount': len(pairs),
        },
    }
    output_dir = repo_root / 'scripts/out'
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / args.output
    output_path.write_text(json.dumps(output, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(output['stats'], ensure_ascii=False, indent=2))
    print(f'lookup: {output_path}')


if __name__ == '__main__':
    main()
