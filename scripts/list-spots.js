import { readFileSync } from 'fs';
const data = JSON.parse(readFileSync('public/data/pohang-tour-spots.json', 'utf8'));
const spots = data.spots;

const hubs = spots
  .filter(s => s.spotRole === 'hub_spot' && s.usage === 'tourist_spot')
  .sort((a, b) => (a.rank || 999) - (b.rank || 999));

const north = hubs.filter(s => s.district.includes('북구')).slice(0, 20);
const south = hubs.filter(s => s.district.includes('남구')).slice(0, 20);
const transport = spots.filter(s => s.usage === 'transport_hub').slice(0, 6);

const fmt = s => `  id='${s.id}' name='${s.name}' rank=${s.rank} lat=${(s.lat||0).toFixed(4)} lng=${(s.lng||0).toFixed(4)} contentId='${s.contentId||''}'`;

console.log('=== 북구 hub_spot (관광지) ===');
north.forEach(s => console.log(fmt(s)));
console.log('\n=== 남구 hub_spot (관광지) ===');
south.forEach(s => console.log(fmt(s)));
console.log('\n=== 교통 거점 ===');
transport.forEach(s => console.log(fmt(s)));
