import { Alert } from 'react-native';

/** 화면에는 한국어 안내만 보이고, 원래 오류(영어일 수 있음)는 PC의 expo 창에 남긴다. */
export function showError(title: string, message: string, error: unknown): void {
  console.log(title, error);
  Alert.alert(title, message, [{ text: '확인' }]);
}
