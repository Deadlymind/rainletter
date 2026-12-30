// Open-Meteo WMO weather interpretation codes, including freezing precipitation.
export function weatherKey(answer) {
  const code = answer?.current?.weather_code;
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,97,99].includes(code)) return 'rain';
  if ([71,73,75,77,85,86].includes(code)) return 'snow';
  if ([0,1,2,3,45,48].includes(code)) return 'dry';
  throw new RangeError('Unknown weather');
}

export function weatherOpens(key, answer) {
  if (key === 'warm' || key === 'clear') {
    const { is_day, cloud_cover, temperature_2m, weather_code } = answer.current;
    if (![0,1].includes(is_day)) throw new RangeError('Missing daylight');
    if (key === 'warm') {
      if (!Number.isFinite(temperature_2m) || Math.abs(temperature_2m) > 100) throw new RangeError('Missing temperature');
      return is_day === 1 && temperature_2m >= 20;
    }
    if (!Number.isFinite(cloud_cover) || cloud_cover < 0 || cloud_cover > 100) throw new RangeError('Missing cloud cover');
    return is_day === 0 && cloud_cover === 0 && weather_code === 0;
  }
  return ['rain', 'snow'].includes(key) && weatherKey(answer) === key;
}
