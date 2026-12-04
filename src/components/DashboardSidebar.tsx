"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CLE_NOTIF_SUIVI, EVENEMENT_NOTIF_SUIVI, effacerNotif, lireNotif } from "@/lib/notificationSuivi";
import { Settings } from "lucide-react";

// Nouvelle photo de profil enregistrée (detail : son adresse) : la barre l'affiche sans recharger la page
export const EVENEMENT_AVATAR = "sorea_avatar_change";

interface DashboardSidebarProps {
  user: {
    firstName: string;
    lastName: string;
    email: string;
    avatarUrl: string | null;
    role: string;
    pseudo?: string | null;
    favoritesCount?: number;
    reservationsCount?: number;
    sessionsCount?: number;
    twoFactorEnabled?: boolean;
  };
  notificationsCount?: number;
}

// Avatar SVG par défaut — silhouette homme ou femme, stable par user
function DefaultAvatar({ seed, size = 80 }: { seed: string; size?: number }) {
  const isFemale = seed.charCodeAt(0) % 2 === 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="rounded-full"
    >
      <rect width="80" height="80" rx="40" fill="#E5E7EB" />
      {isFemale ? (
        <>
          <ellipse cx="40" cy="28" rx="13" ry="14" fill="#9CA3AF" />
          <path
            d="M16 72c0-14.912 10.745-24 24-24s24 9.088 24 24"
            fill="#9CA3AF"
          />
          <path
            d="M27 32 Q26 50 28 54 Q30 56 32 54 Q33 52 33 48"
            stroke="#9CA3AF"
            strokeWidth="3"
            fill="none"
          />
          <path
            d="M53 32 Q54 50 52 54 Q50 56 48 54 Q47 52 47 48"
            stroke="#9CA3AF"
            strokeWidth="3"
            fill="none"
          />
        </>
      ) : (
        <>
          <ellipse cx="40" cy="28" rx="13" ry="14" fill="#9CA3AF" />
          <path
            d="M16 72c0-14.912 10.745-24 24-24s24 9.088 24 24"
            fill="#9CA3AF"
          />
        </>
      )}
    </svg>
  );
}

// Liste de navigation principale (accessible à tous, même aux coachs)
const navItems = [
  {
    href: "/dashboard/dossierperso",
    label: "Vue d'ensemble",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
      </svg>
    ),
  },
  {
    href: "/dashboard/favorites",
    label: "Mes favoris",
    countKey: "favoritesCount" as const,
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
      </svg>
    ),
  },
  {
    href: "/dashboard/panier",
    label: "Mon panier",
    countKey: "reservationsCount" as const,
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
      </svg>
    ),
  },
  {
    href: "/dashboard/challenges",
    label: "Mes challenges",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" />
      </svg>
    ),
  },
  {
    href: "/dashboard/suivi",
    label: "Suivi",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    href: "/dashboard/ambiance",
    label: "Ambiance",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
      </svg>
    ),
  },
];

const adminNavItems = [
  {
    href: "/dashboard/admin",
    label: "Administration",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
  },
  {
    href: "/dashboard/admin/users",
    label: "Utilisateurs",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
    ),
  },
  {
    href: "/dashboard/admin/products",
    label: "Produits",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
  },
  {
    href: "/dashboard/admin/vibe",
    label: "Vibe / News",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2zM7 8h10M7 12h10M7 16h6" />
      </svg>
    ),
  },
];

export default function DashboardSidebar({ user, notificationsCount = 0 }: DashboardSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const isAdmin = user.role === "admin";
  const isCoach = user.role === "coach";

  // Le nom de famille n'apparaît pas dans la barre latérale : pseudo, sinon prénom seul
  const displayName = user.pseudo || user.firstName;
  const avatarSeed = useMemo(() => user.email || user.firstName, [user.email, user.firstName]);

  // Photo changée depuis « Mon compte » : affichée tout de suite (sinon, celle reçue au chargement)
  const [avatarRecent, setAvatarRecent] = useState<string | null>(null);
  const avatarUrl = avatarRecent ?? user.avatarUrl;
  useEffect(() => {
    const surChangement = (e: Event) => {
      const url = (e as CustomEvent<string>).detail;
      if (typeof url === "string" && url) setAvatarRecent(url);
    };
    window.addEventListener(EVENEMENT_AVATAR, surChangement);
    return () => window.removeEventListener(EVENEMENT_AVATAR, surChangement);
  }, []);

  // Badge turquoise de « Suivi » (synthèse du calendrier enregistrée) : disparaît à l'ouverture de « Suivi »
  const [notifSuivi, setNotifSuivi] = useState(false);
  useEffect(() => {
    const maj = () => setNotifSuivi(lireNotif(CLE_NOTIF_SUIVI));
    maj();
    window.addEventListener(EVENEMENT_NOTIF_SUIVI, maj);
    window.addEventListener("storage", maj);
    return () => {
      window.removeEventListener(EVENEMENT_NOTIF_SUIVI, maj);
      window.removeEventListener("storage", maj);
    };
  }, []);
  useEffect(() => {
    if (pathname.startsWith("/dashboard/suivi") && lireNotif(CLE_NOTIF_SUIVI)) effacerNotif(CLE_NOTIF_SUIVI);
  }, [pathname]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } catch (error) {
      console.error("Erreur lors de la déconnexion:", error);
    }
  };

  const renderNavItem = (
    item: { href: string; label: string; icon: React.ReactNode; countKey?: keyof typeof user },
    isAdminItem = false
  ) => {
    // Ces chemins doivent matcher exactement (pas de startsWith)
    const exactMatchPaths = ["/dashboard/dossierperso", "/dashboard/admin", "/dashboard/coach"];
    const isActive = exactMatchPaths.includes(item.href)
      ? pathname === item.href
      : pathname.startsWith(item.href);

    const count = item.countKey !== undefined ? (user[item.countKey] as number | undefined) : undefined;

    return (
      <Link
        key={item.href}
        href={item.href}
        className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-all ${
          isActive
            ? isAdminItem
              ? "bg-red-50/80 shadow-sm text-red-700"
              : "bg-white/80 shadow-sm text-purple-700"
            : isAdminItem
              ? "text-foreground/70 hover:bg-red-50/40 hover:text-red-700"
              : "text-foreground/70 hover:bg-white/40 hover:text-foreground"
        }`}
      >
        <span className={isActive ? (isAdminItem ? "text-red-600" : "text-purple-600") : "text-foreground/50"}>
          {item.icon}
        </span>
        <span className="flex-1">
          <span className="relative">
            {item.label}
            {item.href === "/dashboard/suivi" && notifSuivi && (
              <span className="absolute -top-1 -right-3 w-2.5 h-2.5 bg-[#00CEC9] rounded-full animate-pulse pointer-events-none" />
            )}
          </span>
        </span>
        {count !== undefined && count > 0 && (
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
            isActive
              ? isAdminItem ? "bg-red-100 text-red-700" : "bg-purple-100 text-purple-700"
              : "bg-white/60 text-foreground/50"
          }`}>
            {count}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside
      className="w-72 shrink-0 hidden lg:flex flex-col glass-panel rounded-3xl p-6 sticky top-28 self-start overflow-y-auto"
      style={{ maxHeight: "calc(100vh - 8rem)" }}
    >
      {/* ── PROFIL ── */}
      <div className="flex flex-col items-center text-center pb-6 border-b border-white/30">
        <div className="relative mb-3 group">
          <div className="w-20 h-20 rounded-full overflow-hidden bg-gray-200 shadow-lg ring-2 ring-white/60">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={displayName}
                width={80}
                height={80}
                className="w-full h-full object-cover"
              />
            ) : (
              <DefaultAvatar seed={avatarSeed} size={80} />
            )}
          </div>
        </div>

        {/* Prénom (ou pseudo), centré sous la photo ; l'adresse mail n'est pas affichée */}
        <h3 className="font-bold text-xl text-foreground stroke-none leading-tight -mt-2">{displayName}</h3>

        <span
          className={`mt-2 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
            isAdmin
              ? "bg-red-100 text-red-700"
              : isCoach
                ? "bg-blue-100 text-blue-700"
                : "bg-purple-100 text-purple-700"
          }`}
        >
          {isAdmin ? "Administratrice" : isCoach ? "Coach" : "Membre"}
        </span>

        {/* Paramètres du compte, messagerie et notifications, alignés sous le statut */}
        <div className="flex items-center gap-2 justify-center mt-3">
          <Link
            href="/dashboard/profile?tab=photo"
            className="w-7 h-7 rounded-full flex items-center justify-center bg-white/60 hover:bg-purple-50 text-foreground/40 hover:text-purple-600 transition-all shadow-sm"
            title="Paramètres de mon compte"
            aria-label="Paramètres de mon compte"
          >
            {/* Roue dentée : ouvre les paramètres du compte (/dashboard/profile) */}
            <Settings className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
          </Link>

          <Link
            href="/mot-a-moi"
            className="w-7 h-7 rounded-full flex items-center justify-center bg-white/60 hover:bg-purple-50 text-foreground/40 hover:text-purple-600 transition-all shadow-sm"
            title="Messagerie"
            aria-label="Messagerie"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </Link>

          <Link
            href="/dashboard/messagerie"
            className="relative w-7 h-7 rounded-full flex items-center justify-center bg-white/60 hover:bg-purple-50 text-foreground/40 hover:text-purple-600 transition-all shadow-sm"
            title="Notifications"
            aria-label="Notifications"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {notificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-fuchsia-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center">
                {notificationsCount > 9 ? "9+" : notificationsCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* ── NAVIGATION ── */}
      <nav className="flex-1 mt-5 space-y-1.5">
        {/* « Mes favoris » et « Mon panier » sont masqués pour le moment : retire ce .filter(...) pour les réafficher */}
        {navItems
          .filter((item) => !["/dashboard/favorites", "/dashboard/panier"].includes(item.href))
          .map((item) => renderNavItem(item))}

        {/* Espace dédié uniquement aux coachs */}
        {isCoach && (
          <>
            <div className="pt-4 pb-2 mt-2">
              <p className="text-[10px] uppercase tracking-widest text-foreground/40 font-bold px-4">Espace coach</p>
            </div>
            <Link
              href="/dashboard/coach"
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-all ${
                pathname === "/dashboard/coach"
                  ? "bg-blue-50/80 shadow-sm text-blue-700"
                  : "text-foreground/70 hover:bg-blue-50/40 hover:text-blue-700"
              }`}
            >
              <span className={pathname === "/dashboard/coach" ? "text-blue-600" : "text-foreground/50"}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </span>
              <span className="flex-1">Tableau de bord coach</span>
            </Link>
            <Link
              href="/dashboard/coach/session/create"
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-all ${
                pathname === "/dashboard/coach/session/create"
                  ? "bg-blue-50/80 shadow-sm text-blue-700"
                  : "text-foreground/70 hover:bg-blue-50/40 hover:text-blue-700"
              }`}
            >
              <span className={pathname === "/dashboard/coach/session/create" ? "text-blue-600" : "text-foreground/50"}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" />
                </svg>
              </span>
              <span className="flex-1">Créer une séance</span>
            </Link>
          </>
        )}

        {/* Section admin */}
        {isAdmin && (
          <>
            <div className="pt-4 pb-2 mt-2">
              <p className="text-[10px] uppercase tracking-widest text-foreground/40 font-bold px-4">Administration</p>
            </div>
            {adminNavItems.map((item) => renderNavItem(item, true))}
          </>
        )}
      </nav>

      {/* ── DÉCONNEXION ── */}
      <div className="pt-6 border-t border-white/30 mt-6">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium text-red-500 hover:bg-red-50/60 transition-all w-full cursor-pointer"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          Se déconnecter
        </button>
      </div>
    </aside>
  );
}
