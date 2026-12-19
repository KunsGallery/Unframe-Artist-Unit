// Route only known app intents; never accept a URL as an auth destination.
export function entryRoutes(raw: unknown) {
  const intent = raw === "portfolio" || raw === "crew" || raw === "portfolio-studio" ? raw : null;
  const destination = intent === "portfolio-studio" ? "/dashboard/portfolio"
    : intent === "portfolio" ? "/dashboard/profile" : intent === "crew" ? "/dashboard#crew" : "/dashboard";
  return {destination, onboarding: intent ? `/onboarding?intent=${intent}` : "/onboarding"};
}
