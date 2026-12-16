"use client";

import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { ListChecks } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { useAuth } from "../auth-provider";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";

const adminRoles = ["super_admin", "editor", "curator", "support", "finance", "moderator"];

// Adds "작가 프로필 요청" to the admin navigation.
export default function AdminIntakeTab() {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!user || !db) { setAllowed(false); return; }
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => setAllowed(snapshot.exists() && snapshot.data()?.active === true && adminRoles.includes(String(snapshot.data()?.role))), () => setAllowed(false));
  }, [user]);

  useEffect(() => {
    const find = () => setNav(document.querySelector<HTMLElement>(".admin-nav"));
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  if (!allowed || !nav) return null;
  return createPortal(<a className="admin-editor-tab" href="/admin/intake"><ListChecks size={16} />{tx(locale, "Artist profile requests", "작가 프로필 요청")}</a>, nav);
}
