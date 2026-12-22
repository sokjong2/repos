# 텍스트 변환 프로그램

아이폰 앱이 보낸 녹음을 이 PC에서 텍스트로 바꿉니다. 녹음은 인터넷으로 나가지 않습니다.
Python 3.13이 필요합니다. 처음 실행할 때 변환 모델을 한 번 내려받습니다.

```
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python server.py
```

PC가 느리면 실행 전에 `set TRANSCRIBER_MODEL=small`로 더 가벼운 모델을 고를 수 있습니다. 대신 정확도가 떨어집니다.
