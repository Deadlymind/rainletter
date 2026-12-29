// Open-Meteo WMO weather interpretation codes, including freezing precipitation.
export function weatherKey(answer) {
  const code = answer?.current?.weather_code;
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,97,99].includes(code)) return 'rain';
  if ([71,73,75,77,85,86].includes(code)) return 'snow';
  if ([0,1,2,3,45,48].includes(code)) return 'dry';
  throw new RangeError('Unknown weather');
}

export function weatherOpens(key, answer) {
  return ['rain', 'snow'].includes(key) && weatherKey(answer) === key;
}
