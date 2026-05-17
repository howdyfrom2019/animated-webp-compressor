import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Animated WebP 압축기",
  description: "애니메이션 WebP 파일의 품질, 크기, 인코딩 강도를 조절해 압축합니다."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
