import { Text, type TextProps } from 'react-native';

/** 앱에 넣은 고딕 글꼴(Pretendard). useFonts에 그대로 넘긴다. */
export const FONT_FILES = {
  'Pretendard-Regular': require('../assets/fonts/Pretendard-Regular.otf'),
  'Pretendard-SemiBold': require('../assets/fonts/Pretendard-SemiBold.otf'),
  'Pretendard-Bold': require('../assets/fonts/Pretendard-Bold.otf'),
};

const FAMILY = {
  regular: 'Pretendard-Regular',
  semibold: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
} satisfies Record<string, keyof typeof FONT_FILES>;

type Props = TextProps & { weight?: keyof typeof FAMILY };

/** 화면의 모든 글자는 Text 대신 이것을 써서 같은 글꼴로 보이게 한다. */
export function AppText({ weight = 'regular', style, ...props }: Props) {
  return <Text {...props} style={[{ fontFamily: FAMILY[weight] }, style]} />;
}
