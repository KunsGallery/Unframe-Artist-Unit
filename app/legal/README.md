# 약관·개인정보처리방침

내용은 `legal-content.ts`에 있고 `/terms`, `/privacy`에 공개됩니다. `legalPublished`를 `false`로 바꾸면 두 페이지가 404가 되고 푸터 링크, 가입 화면 안내, 공개 설정의 소개 안내, 가입 때 동의 기록이 함께 꺼집니다.

내용을 바꿀 때:

1. 시행 7일 전(이용자에게 불리하면 30일 전)에 알립니다.
2. `legalVersion`과 `legalEffective`를 새 시행일로 바꿉니다.
3. 환불 기준은 `app/membership/page.tsx`, 삭제 기한은 `app/dashboard/account/page.tsx`에도 나옵니다. 함께 고칩니다.
