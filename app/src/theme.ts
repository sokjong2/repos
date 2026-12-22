import { useColorScheme } from 'react-native';

const light = { background: '#F6F5F2', card: '#FFFFFF', text: '#1D1C1A', muted: '#6B6862', track: '#DEDBD4' };
const dark = { background: '#141312', card: '#22201E', text: '#F3F1EC', muted: '#A09B93', track: '#3A3733' };

export const RED = '#D93A2B';

export function useColors() {
  return useColorScheme() === 'dark' ? dark : light;
}
