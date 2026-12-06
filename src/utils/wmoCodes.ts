import type { AdvisorySeverity } from '../types/weatherApi';

export type WeatherIconKind =
  | 'sun'
  | 'cloud-sun'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export interface WmoInterpretation {
  label: string;
  icon: WeatherIconKind;
  severity: AdvisorySeverity;
  fieldGuidance: string;
}

export function interpretWmoWeather(
  code: number,
  windSpeedKmh = 0,
  precipMm = 0
): WmoInterpretation {
  let label = 'Clear sky';
  let icon: WeatherIconKind = 'sun';
  let baseSeverity: AdvisorySeverity = 'Nominal';

  if (code === 0) {
    label = 'Clear sky';
    icon = 'sun';
  } else if (code === 1) {
    label = 'Mainly clear';
    icon = 'sun';
  } else if (code === 2) {
    label = 'Partly cloudy';
    icon = 'cloud-sun';
  } else if (code === 3) {
    label = 'Overcast';
    icon = 'cloud';
  } else if (code === 45 || code === 48) {
    label = 'Fog / low visibility';
    icon = 'fog';
    baseSeverity = 'Caution';
  } else if (code >= 51 && code <= 57) {
    label = code >= 56 ? 'Freezing drizzle' : 'Light drizzle';
    icon = 'drizzle';
    baseSeverity = code >= 56 ? 'Caution' : 'Nominal';
  } else if (code >= 61 && code <= 67) {
    label = code >= 65 ? 'Heavy rain' : code >= 63 ? 'Moderate rain' : 'Light rain';
    icon = 'rain';
    baseSeverity = code >= 63 ? 'Caution' : 'Nominal';
  } else if (code >= 71 && code <= 77) {
    label = code >= 75 ? 'Heavy snowfall' : 'Snowfall';
    icon = 'snow';
    baseSeverity = code >= 75 ? 'Severe' : 'Caution';
  } else if (code >= 80 && code <= 82) {
    label = code === 82 ? 'Violent rain showers' : 'Rain showers';
    icon = 'rain';
    baseSeverity = code === 82 ? 'Severe' : 'Caution';
  } else if (code === 85 || code === 86) {
    label = 'Snow showers';
    icon = 'snow';
    baseSeverity = 'Caution';
  } else if (code >= 95) {
    label = code >= 96 ? 'Thunderstorm with hail' : 'Thunderstorm';
    icon = 'storm';
    baseSeverity = 'Severe';
  }

  let severity: AdvisorySeverity = baseSeverity;
  if (windSpeedKmh >= 55 || precipMm >= 12) {
    severity = 'Severe';
  } else if (severity === 'Nominal' && (windSpeedKmh >= 35 || precipMm >= 3)) {
    severity = 'Caution';
  }

  let fieldGuidance = 'Clear travel conditions — standard on-site client visits.';
  if (severity === 'Caution') {
    fieldGuidance =
      'Weather caution — allow extra transit buffer or confirm client site access.';
  } else if (severity === 'Severe') {
    fieldGuidance =
      'Severe weather alert — advise remote video meetings and pause non-essential field travel.';
  }

  return { label, icon, severity, fieldGuidance };
}
