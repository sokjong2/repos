# 일상녹음기

아이폰용 녹음 앱입니다. 지금은 무료 앱인 Expo Go에서 실행합니다.

## 아이폰에서 실행하기

1. PC에 [Node.js](https://nodejs.org) LTS를 설치합니다.
2. 아이폰에 App Store의 Expo Go를 설치합니다.
3. [expo.dev](https://expo.dev/signup)에서 무료 계정을 만들고, Expo Go에 로그인합니다.
4. PC의 이 폴더에서 아래 명령을 실행합니다. `login`에는 같은 계정을 씁니다.

   ```
   npm install
   npx expo login
   npx expo start
   ```

5. PC와 같은 와이파이에 연결한 아이폰 카메라로 화면의 QR 코드를 찍습니다.

## 지금 되는 것

- 녹음, 목록, 재생
- 녹음은 아이폰 안에만 저장됩니다. Expo Go를 삭제하면 녹음도 함께 지워집니다.

## 아직 안 되는 것

- 화면이 잠기거나 다른 앱으로 넘어가면 그때까지의 녹음을 저장하고 끝냅니다.
  잠금 중 녹음은 Apple 개발자 계정으로 앱을 직접 설치할 때 추가합니다.
