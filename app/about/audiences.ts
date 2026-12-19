// Only describe functions on public main. An audience is not necessarily an account type.
type Words = { ko: string; en: string };
export const words = (ko: string, en: string): Words => ({ ko, en });
const w = words;
type PaidPlan = { summary: Words; price: Words; benefits: Words; status: Words };
export const galleryMembership: PaidPlan = {
  summary: w("갤러리·기관 멤버십 · 요금과 신청 안내 준비 중.", "Gallery & institution membership · pricing and sign-up details to come."),
  price: w("갤러리·기관 멤버십", "Gallery & institution membership"),
  benefits: w("전시에 맞는 작가를 찾고 연락하는 도구, 멤버 갤러리 표시, 공개모집 관리, 아트페어 안내·홍보 템플릿을 검토하고 있어요.", "We’re exploring tools to find and contact artists, a member-gallery badge, open-call management, and art-fair guides and publicity templates."),
  status: w("요금과 신청 일정은 공개할 때 안내해요. 지금 이용할 수 있는 무료 갤러리 기록과는 별개예요.", "We’ll publish pricing and sign-up dates when they are ready to be announced. Free gallery records are separate."),
};
export const friendsMembership: PaidPlan = {
  summary: w("프렌즈 멤버십 · 컬렉터·아트러버 공통. 가격과 일정 검토 중.", "Friends membership · shared by collectors and art lovers. Pricing and dates under review."),
  price: w("프렌즈 멤버십", "Friends membership"),
  benefits: w("전시 프리뷰 초대, 작가 토크, 크리틱(작업에 대해 피드백을 나누는 자리) 청강과 신작 소식을 먼저 받는 혜택을 검토하고 있어요.", "Ideas include exhibition preview invitations, artist talks, seats at critiques where artists receive feedback, and early news of new work."),
  status: w("컬렉터와 아트러버에게 같은 멤버십이에요. 가격·혜택·신청 일정은 아직 확정되지 않았어요.", "Collectors and art lovers share the same membership. Pricing, benefits and sign-up dates are not final."),
};
type Audience = { id: string; name: Words; label: string; task: Words; free: Words; paid: Words; paidPlan?: PaidPlan;
  first: { headline: Words; prompt: Words; access: Words; href: string; action: Words };
  headline: Words; story: Words; actions: Words[]; example: Words; links: { href: string; label: Words }[] };

export const audiences: Audience[] = [
  {
    id: "artist", name: w("작가", "Artist"), label: "ARTIST",
    first: { headline: w("보낼 곳을 떠올리고, 작품을 고르세요.", "Choose the works for one reader."),
      prompt: w("같은 연작이라도 공모 심사자와 처음 만나는 갤러리에게 보여주고 싶은 순서는 다를 수 있어요. 내 작업에서 이번에 보낼 작품만 골라 순서를 바꿔보세요.", "An open-call jury and a gallery meeting you for the first time may need different introductions. Choose the works you want to send this time and arrange them in your own order."),
      access: w("무료 · 작가 계정으로 로그인", "Free · artist sign-in required"), href: "/dashboard/portfolio", action: w("내 작품으로 포트폴리오 만들기", "Make a portfolio with my works") },
    task: w("작업을 소개하고 싶어요", "I want to show my practice"),
    free: w("작품 등록, 이력 정리, 작품을 골라 만드는 포트폴리오", "Archive works, keep a CV and select pieces for a portfolio"),
    paid: w("선택 사항. 작가 멤버십의 구성과 판매 상태는 아래에 따로 안내해요.", "Optional artist pass. See benefits and availability below."),
    headline: w("같은 작업도, 보내는 곳에 맞게.", "One body of work, more than one introduction."),
    story: w("작가 페이지는 작업실의 서랍처럼, 포트폴리오는 그중 오늘 보여주고 싶은 작품만 꺼내는 용도로 써보세요. 제출처가 달라질 때마다 사진부터 다시 모을 필요가 없어요.", "Think of your artist page as the studio drawer, and a portfolio as the pieces you take out for a particular conversation. You don't need to collect the photos again for every introduction."),
    actions: [
      w("작품 사진과 제목·재료·크기를 한 번 정리한 뒤, 공모용과 갤러리 제안용으로 작품과 순서를 달리해 PDF를 만들어요.", "Record an image, title, materials and dimensions once. Change the selection and order for an open call or a gallery proposal, then export a PDF."),
      w("이력은 A4 CV로 저장하고, 공개한 작품의 상세 페이지에서는 작품을 본 사람이 보낸 문의를 받을 수 있어요.", "Save a printable A4 CV and receive inquiries from people viewing a published work."),
      w("무엇을 만드는 중인지 이야기하고 싶을 때는 작가 커뮤니티 ‘아틀리에 보드’가 있어요. 크루 참여 심사는 멤버십 구매와 별개예요.", "Talk about work in progress with other artists on the Atelier Board. Crew applications are reviewed separately from paid membership."),
    ],
    example: w("같은 연작에서 공모에는 대표작 세 점을, 갤러리 미팅에는 시작과 변화를 보여주는 다섯 점을 골라 보내는 식이에요.", "Pick three defining pieces from a series for a call, or five that show how it changed for a gallery meeting."),
    links: [{ href: "/join#portfolio", label: w("내 포트폴리오 시작하기", "Start a portfolio") }, { href: "/portfolio-example", label: w("포트폴리오 예시 보기", "See a sample portfolio") }],
  },
  {
    id: "gallery", name: w("갤러리", "Gallery"), label: "GALLERY",
    first: { headline: w("다음 전시에 초대하고 싶은 작가를 만나세요.", "Find an artist for your next show."),
      prompt: w("기획 중인 전시에 어울리는 매체 하나를 골라보세요. 눈길이 가는 작가의 이름을 누르면 대표작 한 점 너머로 어떤 작업을 이어왔는지 살펴볼 수 있어요.", "Start with a medium that fits a show you have in mind. Open an artist’s name to see the body of work behind the image that first caught your eye."),
      access: w("무료 · 로그인 없이 열람", "Free · no sign-in to browse"), href: "/artists", action: w("매체별로 작가 찾기", "Find artists by medium") },
    task: w("다음 전시에 함께할 작가를 찾고 싶어요", "I’m looking for artists to exhibit"),
    free: w("공개 작품 탐색, 갤러리 권한 승인 후 내 공간과 전시 기록 관리", "Browse works; manage your space and exhibitions after gallery approval"),
    paid: galleryMembership.summary, paidPlan: galleryMembership,
    headline: w("피드 밖에서, 다음 전시의 작가를.", "Find the next artist beyond your feed."),
    story: w("팔로워 수나 어제 본 피드가 아니라, 어떤 재료를 쓰고 어떤 연작을 이어왔는지 보고 작가를 만나요. U.A.U에 참여해도 갤러리의 이름과 기획은 그대로예요.", "Start with the material an artist keeps returning to, not their follower count. Each participating gallery retains its own name and curatorial direction."),
    actions: [
      w("가입 전에도 작가의 공개 작품과 전시 이력을 살펴볼 수 있어요.", "Explore publicly shared work and exhibition histories before signing in."),
      w("갤러리 권한을 승인받으면 우리 공간의 소개와 전시를 직접 편집하고, 참여 작가와 공개 출품작을 연결해요.", "Once approved, edit your gallery and exhibition records and connect the artists and published works you showed."),
      w("UNFRAME과 Kün’s Gallery도 전시를 소개할 때는 참여 갤러리예요. 가입은 어느 갤러리의 산하에 들어가는 것이 아니며, 계약서·정산율·매출 자료를 낼 필요도 없어요.", "UNFRAME and Kün’s Gallery are fellow participants when presenting exhibitions. Joining does not make you their affiliate or require contracts, commission rates or sales figures."),
    ],
    example: w("섬유 작업을 기획 중이라면, 작품 한 점에서 작가 페이지로 건너가 이전 연작을 살펴보세요. 전시 제안은 그 작가와 직접 이야기를 나누며 시작할 수 있어요.", "Planning a textile show? Move from one work to the artist’s page, read through an earlier series and use that as a starting point for a conversation."),
    links: [{ href: "/enter/gallery", label: w("갤러리 참여 안내", "Gallery participation") }, { href: "/galleries", label: w("참여 갤러리 보기", "Explore galleries") }],
  },
  {
    id: "collector", name: w("컬렉터", "Collector"), label: "COLLECTOR",
    first: { headline: w("한 번 더 보고 싶은 작품부터.", "Start with a work you would look at twice."),
      prompt: w("작품을 열어 재료와 크기를 살펴보세요. 마음이 더 간다면 ‘같은 연작에 작은 작품도 있나요?’처럼 그 작품에서 시작된 질문을 남길 수 있어요. 문의가 구매 약속은 아니에요.", "Open a work to see its medium and size. If you’re still curious, ask a question about that particular piece, like whether the artist made smaller works in the series. An inquiry isn’t a purchase."),
      access: w("무료 · 열람은 비회원, 문의는 로그인", "Free · browse as a guest, sign in to inquire"), href: "/works", action: w("마음에 남는 작품 찾기", "Find a work to revisit") },
    task: w("마음에 남은 작품을 다시 찾고 싶어요", "I want to find a work again"),
    free: w("로그인 후 작품 저장, 작가 팔로우, 작품 문의", "Sign in to save works, follow artists and send work inquiries"),
    paid: friendsMembership.summary, paidPlan: friendsMembership,
    headline: w("소장하기 전에, 오래 바라봐도 좋아요.", "You can take your time before collecting."),
    story: w("컬렉터 계정에 소장 이력이나 구매 약속은 필요 없어요. 눈에 밟힌 작품을 모아두고 시간이 지난 뒤에도 궁금하다면, 그 작품을 보면서 질문을 건네세요.", "You don’t need a collection or a commitment to buy. Keep the work that stays with you, and return later with a question."),
    actions: [
      w("무료 계정으로 로그인하면 작품을 저장하고 다시 만나고 싶은 작가를 팔로우할 수 있어요.", "A free account lets you save works and follow artists you want to revisit."),
      w("공개 작품의 상세 페이지에서 로그인 후 문의하면 어느 작품에 대한 질문인지 작가에게 함께 전달돼요. 저장이나 문의는 구매가 아니에요.", "Sign in on a public work’s page and your inquiry reaches the artist with the work attached. Neither saving nor asking places an order."),
    ],
    example: w("“같은 연작에 종이 작업도 있나요?”처럼 작품 옆에서 물어보세요. 캡처한 사진을 다시 찾거나 작가에게 제목부터 설명하지 않아도 돼요.", "Ask “Are there works on paper in this series?” right beside the piece, without tracking down a screenshot or retyping the title."),
    links: [{ href: "/enter/collector", label: w("컬렉터 계정 안내", "Collector account guide") }, { href: "/works", label: w("작품 보기", "Explore works") }],
  },
  {
    id: "art-lover", name: w("아트러버 · 일반 관람", "Art lover · visitor"), label: "ART LOVER",
    first: { headline: w("전시 하나를 골라, 작가를 따라가 보세요.", "Pick an exhibition and follow a name."),
      prompt: w("미술 용어를 몰라도 괜찮아요. 전시 기록에서 기획한 갤러리와 참여 작가의 이름을 보고, 낯선 이름 하나를 골라 다음 작품으로 건너가 보세요.", "You don’t need the vocabulary first. Look at the gallery and participating artists in an exhibition record, then follow an unfamiliar name to see another work."),
      access: w("무료 · 계정 없이 관람", "Free · no account needed"), href: "/projects", action: w("전시 기록에서 시작하기", "Start with the exhibition archive") },
    task: w("가입하지 않고 구경부터 할래요", "I’d like to look around first"),
    free: w("가입 없이 공개 작가·작품·전시 보기", "Browse public artists, works and exhibitions without an account"),
    paid: friendsMembership.summary, paidPlan: friendsMembership,
    headline: w("처음이라면, 한 점만 보고 가도.", "Start with a single work."),
    story: w("미술을 잘 알지 못해도, 작품을 살 계획이 없어도 괜찮아요. 끌리는 색 하나로 시작해서 누가 만들었는지, 어디서 보여줬는지 따라가 보세요.", "You don’t have to know art or plan to buy it. Start with a colour you like and follow it to the person who made the work and where it was shown."),
    actions: [
      w("아트러버로 구경할 때는 계정을 만들거나 승인받을 필요 없어요. 프렌즈는 관심 있는 분을 위한 선택형 유료 멤버십이에요.", "You don’t need an account or approval to browse as an art lover. Friends is an optional paid membership."),
      w("그냥 볼 때는 로그인하지 않아도 돼요. 마음에 든 작품을 계정에 저장하거나 작가에게 문의하고 싶을 때 무료 컬렉터 계정을 선택해 보세요.", "Stay signed out to browse. If you want to keep a work in your account or message an artist, choose a free collector account."),
    ],
    example: w("전시장에서 만난 작가 이름을 다시 찾아보고, 그 작가의 다른 작품 한 점까지 만나보는 것. 그것만으로도 충분해요.", "Look up an artist you remember from a show and spend a moment with one more piece. That’s a visit, too."),
    links: [{ href: "/works", label: w("가입 없이 작품 보기", "Browse without signing up") }, { href: "/projects", label: w("전시 기록 보기", "Explore exhibition records") }],
  },
];
