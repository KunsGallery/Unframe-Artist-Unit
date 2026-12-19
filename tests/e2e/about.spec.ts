import { expect, test } from "@playwright/test";

for (const viewport of [{width:1440,height:960}, {width:390,height:844}, {width:320,height:720}]) {
  test(`About is reachable from home and each guide is usable at ${viewport.width}px`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion:"reduce" });
    await page.goto("/");
    const menu = page.getByRole("button", {name:"메뉴 열기"});
    if (await menu.isVisible()) await menu.click();
    const about = page.locator("#main-navigation").getByRole("link",{name:"About",exact:true});
    await expect(about).toBeVisible();
    await about.click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("heading",{level:1})).toContainText("작품 한 점에서");
    const index = page.getByRole("navigation", {name:"관심별 이용 안내"});
    await page.getByRole("link",{name:"프링이 만나기"}).click();
    await expect(page).toHaveURL(/\/about#pring$/);
    const pring = page.getByRole("region",{name:"프링이를 소개해요."});
    const titles = ["작가의 어시스트","갤러리의 인턴","컬렉터의 개인 비서","아트러버의 도슨트"];
    for (const title of titles) await expect(pring.getByRole("heading",{name:title})).toBeVisible();
    await expect(pring).toContainText("언프레임의 마스코트");
    await expect(pring).toContainText("어떻게 도울 수 있는지 보여주는 예시");
    const portrait = pring.getByRole("img",{name:/마스코트 프링이$/});
    await expect.poll(() => portrait.evaluate(im => (im as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await pring.locator('a[href="#gallery"]').click();
    await expect(page).toHaveURL(/\/about#gallery$/);
    for (const slug of ["artist","gallery","collector","art-lover"]) {
      const target = page.locator(`section#${slug}`);
      await index.locator(`a[href="/about?for=${slug}#guide-top"]`).click();
      await expect(index.locator('[aria-current="page"]')).toHaveAttribute("href", `/about?for=${slug}#guide-top`);
      await page.getByRole("link",{name:"이 역할의 무료·유료 안내"}).click();
      await expect(page).toHaveURL(new RegExp(`for=${slug}#${slug}$`));
      await expect(target.getByRole("heading",{level:3})).toBeInViewport();
      const box = await target.getByRole("heading",{level:3}).boundingBox();
      expect(box!.y).toBeGreaterThan(0);
    }
    await expect(page.locator("#art-lover")).toContainText("계정을 만들거나 승인받을 필요 없어요");
    const table = page.locator(".ag-comparison");
    await expect(table.locator("div").filter({has: page.locator('a[href="#gallery"]')})).toContainText("갤러리·기관 멤버십");
    for (const slug of ["collector","art-lover"]) {
      await expect(table.locator("div").filter({has: page.locator(`a[href="#${slug}"]`)})).toContainText("프렌즈 멤버십");
      await expect(page.locator(`#${slug}`)).toContainText("가격·혜택·신청 일정은 아직 확정되지 않았어요");
    }
    await expect(page.locator("#gallery")).toContainText("요금과 신청 일정은 공개할 때 안내");
    await expect(page.locator("main")).not.toContainText(/별도 (갤러리|컬렉터) 유료 플랜은 없어요|29,000|19,000/);
    await expect(page.locator("#gallery")).not.toContainText("49,000");
    await expect(page.locator("#artist-membership")).toContainText("69,000");
    await expect(page.locator("#artist-membership")).toContainText("49,000");
    await expect(page.locator("#on-the-table")).toContainText("아직 확정되거나 제공되는 혜택이 아니에요");
    const faq = page.locator(".ag-faq details").first();
    await faq.locator("summary").click();
    await expect(faq.locator("p")).toBeVisible();
    const overflow = await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.locator("#art-lover").getByRole("link",{name:"가입 없이 작품 보기"}).click();
    await expect(page).toHaveURL(/\/works$/);
  });
}

test("English locale, pass disclosure and real article link", async ({page}) => {
  await page.goto("/about");
  await page.getByRole("button",{name:"EN",exact:true}).click();
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await expect(page.getByRole("navigation",{name:"Choose your guide"}).getByRole("link")).toHaveCount(4);
  const pring = page.getByRole("region",{name:"Meet Pring."});
  for (const title of ["The artist’s assistant","The gallery’s intern","The collector’s personal assistant","The art lover’s docent"]) {
    await expect(pring.getByRole("heading",{name:title})).toBeVisible();
  }
  await expect(pring).toContainText("These sample lines illustrate");
  await expect(page.locator("#on-the-table")).toContainText("not currently included benefits");
  await expect(page.locator("#art-lover")).toContainText("don’t need an account");
  await expect(page.locator("#gallery")).toContainText("Gallery & institution membership");
  for (const slug of ["collector","art-lover"]) {
    await expect(page.locator(`#${slug}`)).toContainText("Pricing, benefits and sign-up dates are not final.");
  }
  const friendsFaq = page.locator(".ag-faq details").filter({hasText:"Can art lovers choose a paid membership?"});
  await friendsFaq.locator("summary").click();
  await expect(friendsFaq.locator("p")).toContainText("both eligible for the Friends membership");
  await expect(page.getByRole("link",{name:"Read U# 026"})).toHaveAttribute("href","https://magazine.unframe.kr/article/026");
  await page.getByRole("link",{name:"Membership details and availability"}).click();
  await expect(page).toHaveURL(/\/membership$/);
  await expect(page.getByRole("heading",{level:1})).toBeVisible();
});

const firstSteps = [
  { role:"artist", label:"내 작품으로 포트폴리오 만들기", url:"/dashboard/portfolio" },
  { role:"gallery", label:"매체별로 작가 찾기", url:"/artists" },
  { role:"collector", label:"마음에 남는 작품 찾기", url:"/works" },
  { role:"art-lover", label:"전시 기록에서 시작하기", url:"/projects" },
];
test("a shared first-step link takes each reader to a real destination and survives Back", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  for (const step of firstSteps) {
    await page.goto(`/about?for=${step.role}`); // QR or shared link, no fragment required
    const card = page.locator(".ag-first-step");
    await expect(card.getByRole("heading",{level:1})).toBeInViewport();
    await expect(card).toContainText("무료");
    await card.getByRole("link",{name:step.label}).click();
    await expect(page).toHaveURL(new RegExp(step.url + "$"));
    if (step.role === "artist") {
      const signIn = page.getByRole("link",{name:"로그인하고 내 포트폴리오 열기"});
      await expect(signIn).toHaveAttribute("href", "/login?intent=portfolio-studio");
      await signIn.click();
      await expect(page.getByRole("heading",{level:1})).toHaveText("U.A.U 로그인");
      await page.goBack();
    } else {
      await expect(page.locator("main h1")).toBeVisible();
    }
    await page.goBack();
    await expect(card.getByRole("link",{name:step.label})).toBeVisible();
  }
});

test("old anchors, unknown and duplicate roles do not select a wrong guide", async ({page})=>{
  for (const url of ["/about#gallery","/about?for=unknown","/about?for=artist&for=gallery"]) {
    await page.goto(url);
    await expect(page.locator("main h1")).toContainText("작품 한 점에서");
    await expect(page.locator(".ag-index [aria-current]")).toHaveCount(0);
    if (url.includes("#gallery")) await expect(page.locator("#gallery-title")).toBeInViewport();
  }
  await page.goto("/about?for=artist");
  await page.getByRole("button",{name:"EN",exact:true}).click();
  await expect(page.locator(".ag-first-step h1")).toContainText("Choose the works");
  await page.getByRole("link",{name:"View a sample without signing in"}).click();
  await expect(page).toHaveURL(/\/portfolio-example$/);
  await expect(page.getByRole("heading",{level:1})).toHaveText("Artist A");
});
