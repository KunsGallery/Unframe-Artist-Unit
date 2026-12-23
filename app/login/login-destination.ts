import type { UauAccountType } from "../profile";

const roles: readonly UauAccountType[] = ["artist", "curator", "gallery", "collector", "director", "institution"];

/** Only known roles can be carried from an entry page into sign-up. */
export function signupRole(value?: unknown): UauAccountType | undefined {
  return roles.find((role) => role === value);
}

/** The sign-up form, with the role already chosen on the page the person came from. */
export function signupHref(role: UauAccountType, intent?: string) {
  return `/login?${new URLSearchParams({ mode: "signup", role, ...(intent ? { intent } : {}) })}`;
}

/** Only known intent names can change the internal destination after sign-in. */
export function loginDestination(intent?: unknown) {
  switch (intent) {
    case "portfolio": return "/dashboard/profile";
    case "crew": return "/dashboard#crew";
    case "exhibition-studio": return "/dashboard/exhibitions";
    case "artist-feedback": return "/dashboard/feedback";
    case "open-table": return "/open-table";
    case "fairs": return "/dashboard/fairs";
    case "invite": return "/invite";
    case "season": return "/opening-season";
    default:
      // "fair-{fairId}" returns a gallery to that fair's booth page.
      if (typeof intent === "string" && /^fair-[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(intent)) return `/fairs/${intent.slice(5)}/booth`;
      return "/dashboard";
  }
}

export function onboardingDestination(intent?: unknown, role?: unknown) {
  const query = new URLSearchParams();
  if (typeof intent === "string" && loginDestination(intent) !== "/dashboard") query.set("intent", intent);
  const known = signupRole(role);
  if (known) query.set("role", known);
  return query.size ? `/onboarding?${query}` : "/onboarding";
}

/** intent and role survive the extra email step. */
function withEntry(path: string, intent?: unknown, role?: unknown) {
  const query = onboardingDestination(intent, role).split("?")[1];
  return query ? `${path}?${query}` : path;
}
export const loginHref = (intent?: unknown, role?: unknown) => withEntry("/login", intent, role);
export const emailStep = (intent?: unknown, role?: unknown) => withEntry("/login/email", intent, role);
