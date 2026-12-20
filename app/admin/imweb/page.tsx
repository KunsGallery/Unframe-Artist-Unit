import { ImwebAdmin } from "./imweb-admin";

export const metadata = { title: "Imweb store · Admin", robots: { index: false }, referrer: "no-referrer" as const };

export default function AdminImwebPage() {
  return <ImwebAdmin />;
}
