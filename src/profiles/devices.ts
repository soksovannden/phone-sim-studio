import { DeviceProfileSpec } from '../core/types';

export const DEVICE_PROFILES: DeviceProfileSpec[] = [
  {
    id: 'iphone-16-pro',
    name: 'iPhone 16 Pro',
    os: 'ios',
    island: 'dynamic',
    width: 402,
    height: 874,
    dpr: 3,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'iphone-16-promax',
    name: 'iPhone 16 Pro Max',
    os: 'ios',
    island: 'dynamic',
    width: 440,
    height: 956,
    dpr: 3,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'iphone-se',
    name: 'iPhone SE',
    os: 'ios',
    island: 'classic',
    width: 375,
    height: 667,
    dpr: 2,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'android-lab',
    name: 'Android Lab',
    os: 'android',
    island: 'punch',
    width: 412,
    height: 915,
    dpr: 2.6,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  },
];
