# 카카오·네이버 로그인 켜기

코드는 준비되어 있습니다. 카카오는 등록을 마쳐 켜져 있고, 네이버 버튼은 아래를 마치기 전까지 보이지 않습니다. 비밀 키는 Firebase 콘솔에만 넣고 채팅이나 코드에 남기지 않습니다.

카카오에 넣을 Callback(Redirect) 주소는 Firebase가 등록 화면에서 보여 주는 주소를 그대로 복사합니다. 보통 `https://<authDomain>/__/auth/handler` 모양입니다.

## 1. Firebase

1. Firebase 콘솔에서 `unframe-uau` 프로젝트를 종량제(Blaze)로 바꿉니다. 예산 알림도 함께 설정합니다.
2. Authentication → 설정에서 Identity Platform으로 업그레이드합니다.

## 2. 카카오

1. [카카오 디벨로퍼스](https://developers.kakao.com)에서 앱을 만들고 비즈 앱으로 전환합니다.
2. 카카오 로그인을 켜고 **OpenID Connect 활성화**를 켭니다.
3. Redirect URI에 위 Callback 주소를 넣습니다.
4. 동의항목에서 닉네임과 카카오계정(이메일)을 설정합니다. 이메일은 신청이 필요합니다.
5. Client Secret을 만들고 사용으로 바꿉니다.
6. Firebase → Authentication → 로그인 방법 → OpenID Connect 추가
   - 방식: 코드 흐름(Code flow)
   - 이름: `kakao` (제공업체 ID가 `oidc.kakao`인지 확인)
   - 클라이언트 ID: 카카오 REST API 키
   - 발급자: `https://kauth.kakao.com`
   - 보안 비밀: 카카오 Client Secret

## 3. 네이버

1. [네이버 개발자센터](https://developers.naver.com)에서 애플리케이션을 등록하고 네이버 로그인을 고릅니다.
2. 서비스 URL `https://uau.unframe.kr`, Callback URL `https://uau.unframe.kr/login/naver`를 넣습니다.
3. Firebase에 같은 방법으로 추가합니다.
   - 이름: `naver` (제공업체 ID가 `oidc.naver`인지 확인)
   - 발급자: `https://nid.naver.com`
4. 제공 정보(권한)는 모두 비워 두고, 로고 이미지를 올립니다. **Public Client는 켭니다(ON).** 네이버 회원정보 응답에 `sub`가 없어 Firebase가 직접 마치지 못하므로, U.A.U가 ID 토큰을 받아 Firebase에 넘깁니다(`app/login/naver-sign-in.ts`).
5. 검수 전에는 앱을 등록한 아이디와 멤버관리에 넣은 아이디만 로그인됩니다. `https://uau.unframe.kr/login?naver=test`에서만 버튼이 보입니다.
6. 이 주소에서 가입 과정을 캡처해 검수를 신청합니다.

네이버는 로그인 정보에 이메일이 없습니다. 처음 가입한 사람은 이메일을 입력하고 가입을 이어 갑니다. 확인 메일을 누른 뒤부터 문의 메일을 받습니다.

## 4. 켜기

카카오는 켜져 있습니다. 네이버는 검수 승인 뒤 Netlify 환경 변수에 `NEXT_PUBLIC_LOGIN_NAVER=1`을 넣고 다시 배포합니다.

켠 뒤 확인할 것: 새 가입, 다시 로그인, 이메일 동의 거부, 이미 가입한 이메일, 내 계정에서 연결, 탈퇴, 휴대폰 카카오톡 안 브라우저.
