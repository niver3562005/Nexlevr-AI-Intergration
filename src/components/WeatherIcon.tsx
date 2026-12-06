import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
} from 'lucide-react';
import type { WeatherIconKind } from '../utils/wmoCodes';

interface WeatherIconProps {
  kind: WeatherIconKind;
  className?: string;
}

export function WeatherIcon({ kind, className = 'w-4 h-4' }: WeatherIconProps) {
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-amber-500`} aria-hidden="true" />;
    case 'cloud-sun':
      return <CloudSun className={`${className} text-amber-500`} aria-hidden="true" />;
    case 'cloud':
      return <Cloud className={`${className} text-slate-500`} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-500`} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-blue-500`} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={`${className} text-blue-600`} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-sky-500`} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={`${className} text-red-600`} aria-hidden="true" />;
  }
}
