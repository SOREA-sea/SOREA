"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CLE_NOTIF_ESPACE, EVENEMENT_NOTIF_SUIVI, effacerNotif, lireNotif } from "@/lib/notificationSuivi";

const NAV_LINKS = [
  //{ label: "Shopping", href: "/shop" },
  //{ label: "Coaching", href: "/coaching" },
  { label: "Challenges", href: "/challenge" },
  //{ label: "Mon Carnet", href: "/carnet" },
  //{ label: "Vibe", href: "/vibe" },
  { label: "Mon suivi", href: "/suivi" },
  { label: "Mon programme", href: "/fil_rouge" },
  //{ label: "Ambassadeur", href: "/ambassador" }
];

export default function Navbar({ isLoggedIn = false }: { isLoggedIn?: boolean }) {
  const pathname = usePathname();
  const [sessionUser, setSessionUser] = useState<{ id: string } | null>(null);
  const [sessionChecked, setSessionChecked] = useState(isLoggedIn);

  const [hasNotification, setHasNotification] = useState(false);

  // Badge turquoise de « Mon espace » (synthèse du calendrier enregistrée)
  const [notifEspace, setNotifEspace] = useState(false);
  useEffect(() => {
    const maj = () => setNotifEspace(lireNotif(CLE_NOTIF_ESPACE));
    maj();
    window.addEventListener(EVENEMENT_NOTIF_SUIVI, maj);
    window.addEventListener('storage', maj);
    return () => {
      window.removeEventListener(EVENEMENT_NOTIF_SUIVI, maj);
      window.removeEventListener('storage', maj);
    };
  }, []);
  useEffect(() => {
    // Vérifier l'état initial au chargement
    if (typeof window !== 'undefined') {
      setHasNotification(localStorage.getItem('sorea_has_notification') === 'true');

      const handleStorageUpdate = () => {
        setHasNotification(localStorage.getItem('sorea_has_notification') === 'true');
      };

      window.addEventListener('sorea_notification_update', handleStorageUpdate);
      window.addEventListener('storage', handleStorageUpdate);

      return () => {
        window.removeEventListener('sorea_notification_update', handleStorageUpdate);
        window.removeEventListener('storage', handleStorageUpdate);
      };
    }
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      return;
    }

    let cancelled = false;

    const loadSession = async () => {
      try {
        const response = await fetch("/api/auth/me", { credentials: "include" });
        if (!response.ok) {
          if (!cancelled) setSessionUser(null);
          return;
        }

        const data = await response.json();
        if (!cancelled) setSessionUser(data.user ?? null);
      } catch {
        if (!cancelled) setSessionUser(null);
      } finally {
        if (!cancelled) setSessionChecked(true);
      }
    };

    loadSession();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn]);

  const isAuthenticated = isLoggedIn || !!sessionUser;
  const ctaLabel = isAuthenticated ? "Mon espace" : "Se connecter";
  const ctaHref = isAuthenticated ? "/dashboard/dossierperso" : "/login";

  return (
    <>
      <header className="sorea-navbar">
        <Link href="/" className="sorea-logo-link" aria-label="Accueil SOREA">
          <Image
            src="/image_Design-SOREA/Logo-SOREA1.svg"
            alt="Logo SOREA"
            width={64}
            height={64}
            priority
          />
        </Link>

        <div className="sorea-navbar-panel">
          <nav className="sorea-navbar-nav" aria-label="Navigation principale">

            {NAV_LINKS.map((link) => {
  const isMonSuivi = link.href === "/suivi";

  return (
    <Link
      key={link.label}
      href={link.href}
      onClick={() => {
        if (isMonSuivi && typeof window !== 'undefined') {
          setHasNotification(false);
          localStorage.removeItem('sorea_has_notification'); // Nettoyage au clic
        }
      }}
      className={`sorea-navbar-link relative h-full flex items-center px-2 ${pathname === link.href ? "sorea-navbar-link--active" : ""}`}
    >
      <span>{link.label}</span>

      {/* 🌟 NOUVEAU : Affichage du badge de notification sur "Mon suivi" */}
      {isMonSuivi && hasNotification && (
        <span className="absolute top-0 -right-2 w-2 h-2 bg-[#00CEC9] rounded-full animate-pulse shrink-0 pointer-events-none" />
      )}

    </Link>
  );
})}

          </nav>

          <Link
            href={ctaHref}
            className="sorea-cta-btn relative"
            onClick={() => {
              if (isAuthenticated && notifEspace) {
                setNotifEspace(false);
                effacerNotif(CLE_NOTIF_ESPACE);
              }
            }}
          >
            <span className="relative">
              {sessionChecked || isAuthenticated ? ctaLabel : "Se connecter"}
              {/* Badge : synthèse du calendrier enregistrée (« Enregistrer les symptômes ») */}
              {isAuthenticated && notifEspace && (
                <span className="absolute -top-1.5 -right-3 w-2.5 h-2.5 bg-[#00CEC9] rounded-full animate-pulse pointer-events-none" />
              )}
            </span>
          </Link>
        </div>
      </header>

      <style>{`
        .sorea-navbar {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          z-index: 40;
          display: flex;
          align-items: center;
          gap: 30px;
          height: 78px;
          padding: 7px 46px 7px 46px;
          pointer-events: all;
        }

        .sorea-logo-link {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 64px;
          height: 64px;
          flex-shrink: 0;
          overflow: hidden;
          border-radius: 999px;
          text-decoration: none;
          filter: drop-shadow(0 2px 2px rgba(35, 18, 58, 0.18));
        }

        .sorea-logo-link img {
          width: 64px;
          height: 64px;
          object-fit: cover;
        }

        .sorea-navbar-panel {
          display: flex;
          align-items: center;
          gap: 24px;
          flex: 1;
          min-width: 0;
          min-height: 66px;
          padding: 0 22px;
          border-radius: 46px;
          background: var(--color-Blanc-Violet);
          box-shadow: inset 0 -4px 2px 0 rgba(171, 160, 189, 0.76), 0 3px 13.6px 0 rgba(0, 0, 0, 0.13);
        }

        .sorea-navbar-nav {
          display: flex;
          align-items: center;
          gap: clamp(28px, 4.4vw, 56px);
          flex: 1;
          min-width: 0;
          overflow-x: auto;
          scrollbar-width: none;
          margin-left: 35px; /* Ajustez la valeur en pixels selon le décalage souhaité */
        }

        .sorea-navbar-nav::-webkit-scrollbar {
          display: none;
        }

        .sorea-navbar-link {
          position: relative;
          padding: 4px 0;
          color: var(--color-SOREA-V1);
          font-family: var(--font-inria-sans), serif;
          font-size: 16px;
          font-weight: 500;
          line-height: 1;
          letter-spacing: 0;
          text-decoration: none;
          white-space: nowrap;
          transition: color 0.18s ease, transform 0.18s ease;
        }

        .sorea-navbar-link::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          bottom: -7px;
          height: 2px;
          border-radius: 999px;
          background: linear-gradient(90deg, #8b47ff, #ff80c4);
          opacity: 0;
          transition: opacity 0.18s ease;
        }

        .sorea-navbar-link:hover,
        .sorea-navbar-link--active {
          color: var(--color-SOREA-R1);
        }

        .sorea-navbar-link:hover::after {
          opacity: 1;
        }

        .sorea-cta-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 150px;
          min-height: 42px;
          padding: 12px 22px;
          flex-shrink: 0;
          border-radius: 40px;
          background: var(--color-SOREA-V1);
          color: #fff;
          font-family: var(--font-inria-sans), serif;
          font-size: 16px;
          font-weight: 700;
          line-height: 1;
          letter-spacing: 0;
          text-decoration: none;
          white-space: nowrap;
          
        }

        .sorea-cta-btn:hover {
          background: #7133b8;
        }

        @media (max-width: 768px) {
          .sorea-navbar {
            gap: 12px;
            height: auto;
            min-height: 78px;
            padding: 8px 14px;
          }

          .sorea-logo-link,
          .sorea-logo-link img {
            width: 56px;
            height: 56px;
          }

          .sorea-navbar-panel {
            min-height: 58px;
            padding: 0 16px;
            gap: 16px;
            border-radius: 16px;
          }

          .sorea-navbar-nav {
            gap: 20px;
            margin-left: 0;
          }

          .sorea-navbar-link {
            font-size: 15px;
          }

          /* Bouton « Mon espace » / « Se connecter » gardé en mobile (seul accès au tableau de bord), en version compacte */
          .sorea-cta-btn {
            min-width: 0;
            min-height: 36px;
            padding: 8px 14px;
            font-size: 14px;
          }
        }

        @media (max-width: 480px) {
          .sorea-navbar {
            gap: 8px;
            padding: 8px 10px;
          }

          .sorea-logo-link,
          .sorea-logo-link img {
            width: 48px;
            height: 48px;
          }

          .sorea-navbar-panel {
            padding: 0 12px;
            gap: 10px;
          }

          .sorea-navbar-nav {
            gap: 12px;
          }

          .sorea-navbar-link {
            font-size: 14px;
          }

          .sorea-cta-btn {
            padding: 8px 12px;
            font-size: 13px;
          }
        }
      `}</style>
    </>
  );
}