/** Only known intent names can change the internal destination after sign-in. */
export function loginDestination(intent?: unknown) {
  switch (intent) {
    case "portfolio": return "/dashboard/profile";
    case "crew": return "/dashboard#crew";
    case "exhibition-studio": return "/dashboard/exhibitions";
    case "artist-feedback": return "/dashboard/feedback";
    case "open-table": return "/open-table";
    default: return "/dashboard";
  }
}

export function onboardingDestination(intent?: unknown) {
  return typeof intent === "string" && loginDestination(intent) !== "/dashboard"
    ? `/onboarding?intent=${encodeURIComponent(intent)}`
    : "/onboarding";
}
