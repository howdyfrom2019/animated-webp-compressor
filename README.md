# Animated WebP 압축기

한국어 UI로 animated WebP 파일을 여러 개 업로드하고 품질, 인코딩 강도, 크기 축소율을 조절해 압축하는 Next.js 앱입니다. 서버 라우트에서 `sharp`를 사용해 애니메이션 프레임을 유지합니다.

## 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`으로 접속합니다.

## 배포

Vercel에 그대로 배포할 수 있습니다.

```bash
npm run build
```

## 주요 기능

- animated WebP 다중 업로드 및 미리보기
- 품질 1-100 조절
- 인코딩 강도 0-6 조절
- 이미지 크기 10-100% 축소
- 무손실, 선명도 보정, 메타데이터 제거 옵션
- 파일별 압축 후 용량, 감소율, 프레임 수 표시
- 전체 압축 후 용량과 감소율 표시
- 결과 WebP 개별 다운로드
