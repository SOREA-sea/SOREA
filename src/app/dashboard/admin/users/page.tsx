"use client";

import { useState, useEffect } from "react";
import { AVATAR_PAR_DEFAUT } from "@/lib/avatarParDefaut";
import { aRole, libelleRole, libelleRoles, rolesDe } from "@/lib/roles";

interface UserData {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  isActive: boolean;
  avatarUrl: string | null;
  createdAt: string;
  timezone: string;
  derniereConnexion: string | null;
  _count: {
    bookings: number;
    favoriteProducts: number;
  };
}

interface ActiviteData {
  connexions: { at: string; timezone: string; userAgent: string | null }[];
  jeux: { game: string; n: number; derniere: string }[];
  jeuLePlusUtilise: string | null;
}

// Libellés lisibles des jeux suivis
const LIBELLE_JEU: Record<string, string> = {
  "roue-nutrition": "Roue Nutrition",
  "roue-sport": "Roue Sport",
  "roue-bien-etre": "Roue Bien-être",
  "miroir": "Miroir",
  "fil-rouge": "Fil Rouge",
  "visualisation": "Visualisation",
};

// Formate une date (gardée en UTC) dans le fuseau horaire de l'utilisatrice (« son pays »)
function formatDansFuseau(iso: string, timezone: string): string {
  try {
    return new Date(iso).toLocaleString("fr-FR", {
      timeZone: timezone,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return new Date(iso).toLocaleString("fr-FR");
  }
}

function RoleSelector({ currentRoles, onSave, disabled, openUpwards }: { currentRoles: string, onSave: (newRoles: string) => void, disabled: boolean, openUpwards?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  
  const rolesArray: string[] = rolesDe(currentRoles);

  // Une base obligatoire (Membre ou Coach), l'Ambassadrice s'y ajoute ; Admin est seul
  const toggleRole = (role: string) => {
    if (role === 'admin') {
      if (!rolesArray.includes('admin')) onSave('admin');
      setIsOpen(false);
      return;
    }
    const estAdmin = rolesArray.includes('admin');
    const ambassadrice = !estAdmin && rolesArray.includes('ambassador');
    const base = rolesArray.includes('coach') ? 'coach' : 'user';

    let nouveaux: string[];
    if (role === 'ambassador') {
      nouveaux = ambassadrice ? [base] : [base, 'ambassador'];
    } else {
      if (!estAdmin && role === base) return; // la base ne se décoche pas : choisir l'autre pour changer
      nouveaux = ambassadrice ? [role, 'ambassador'] : [role];
    }
    onSave(nouveaux.join(','));
  };

  const getRoleLabel = () => libelleRoles(currentRoles);

  return (
    <div className="relative w-full min-w-[160px]">
      <button 
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className="px-3 py-1.5 w-full text-left rounded-full text-xs font-semibold bg-white border border-purple-200 hover:border-purple-300 outline-none flex justify-between items-center text-purple-900 focus:ring-2 focus:ring-purple-300 transition-colors disabled:opacity-50"
      >
        <span className="truncate mr-2">{getRoleLabel()}</span>
        <svg className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
      </button>
      
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)}></div>
          <div className={`absolute z-50 w-full bg-white border border-purple-100 rounded-xl shadow-lg p-2 flex flex-col gap-1 left-0 ${openUpwards ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
            <div className="text-[10px] uppercase font-bold text-gray-400 px-2 pb-1">Membre ou Coach, + Ambassadrice</div>
            
            {(['user', 'coach', 'ambassador'] as const).map(roleOption => {
              const isSelected = rolesArray.includes(roleOption);
              return (
                <label key={roleOption} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${isSelected ? 'bg-purple-50 text-purple-700' : 'hover:bg-gray-50 text-gray-700'}`}>
                  <input 
                    type="checkbox" 
                    className="rounded border-purple-300 text-purple-600 focus:ring-purple-500 disabled:opacity-50 cursor-pointer"
                    checked={isSelected}
                    onChange={() => toggleRole(roleOption)}
                  />
                  {libelleRole(roleOption)}
                </label>
              );
            })}
            
            <div className="h-px bg-gray-100 my-1"></div>
            
            <label className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${rolesArray.includes('admin') ? 'bg-red-50 text-[var(--color-SOREA-Red)]' : 'hover:bg-gray-50 text-gray-700'}`}>
              <input 
                type="checkbox" 
                className="rounded border-red-300 text-[var(--color-SOREA-Red)] focus:ring-[var(--color-SOREA-Red)] cursor-pointer"
                checked={rolesArray.includes('admin')}
                onChange={() => toggleRole('admin')}
              />
              Admin
            </label>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [filter, setFilter] = useState<"all" | "user" | "coach" | "ambassador" | "admin">("all");
  const [search, setSearch] = useState("");
  // Fenêtre d'activité (historique de connexion + jeux) d'une utilisatrice
  const [activiteUser, setActiviteUser] = useState<UserData | null>(null);
  const [activite, setActivite] = useState<ActiviteData | null>(null);
  const [activiteLoading, setActiviteLoading] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  async function fetchUsers() {
    try {
      const res = await fetch("/api/admin/users");
      if (!res.ok) throw new Error("Erreur");
      const data = await res.json();
      setUsers(data.users);
    } catch (error) {
      setMessage({ type: "error", text: "Impossible de charger les utilisateurs" });
    } finally {
      setIsLoading(false);
    }
  };

  const ouvrirActivite = async (u: UserData) => {
    setActiviteUser(u);
    setActivite(null);
    setActiviteLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/activity`);
      const data = await res.json();
      if (res.ok) setActivite(data);
    } catch {
      /* laissé vide : la fenêtre affichera l'erreur de chargement */
    } finally {
      setActiviteLoading(false);
    }
  };

  const toggleActive = async (userId: number, currentActive: boolean) => {
    setActionLoading(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, isActive: !currentActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isActive: !currentActive } : u))
      );
      setMessage({ type: "success", text: `Utilisateur ${!currentActive ? "activé" : "désactivé"}` });
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const changeRole = async (userId: number, newRole: string) => {
    setActionLoading(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
      setMessage({ type: "success", text: "Rôle mis à jour" });
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const deleteUser = async (userId: number, userName: string) => {
    if (!confirm(`Supprimer définitivement ${userName} ?`)) return;

    setActionLoading(userId);
    try {
      const res = await fetch(`/api/admin/users?id=${userId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setMessage({ type: "success", text: "Utilisateur supprimé" });
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesFilter = filter === "all" || aRole(u.role, filter);
    const matchesSearch =
      search === "" ||
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-3 mb-1">
          <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-100 text-[var(--color-SOREA-Red)]">
            Admin
          </span>
        </div>
        <h1 className="text-3xl md:text-4xl font-black section-title">Gestion des utilisateurs</h1>
        <p className="text-foreground/60 mt-2">
          {users.length} utilisateurs inscrits sur la plateforme.
        </p>
      </header>

      {message && (
        <div className={`p-4 rounded-2xl text-sm font-medium ${
          message.type === "success"
            ? "bg-green-50/80 text-green-700 border border-green-200"
            : "bg-red-50/80 text-[var(--color-SOREA-Red)] border border-red-200"
        }`}>
          {message.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Rechercher un utilisateur..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full p-3.5 rounded-full border border-white/80 bg-white/75 shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)] outline-none focus:ring-2 focus:ring-purple-300 transition-all placeholder:text-gray-400 text-sm"
          />
        </div>
        <div className="flex bg-white/50 p-1 rounded-full border border-white/60 shrink-0">
          {(["all", "user", "coach", "ambassador", "admin"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2.5 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                filter === f
                  ? "bg-white shadow-sm text-purple-700"
                  : "text-foreground/60 hover:text-foreground"
              }`}
            >
              {f === "all" ? "Tous" : f === "user" ? "Membres" : f === "coach" ? "Coachs" : f === "ambassador" ? "Ambassadrices" : "Admins"}
            </button>
          ))}
        </div>
      </div>

      {/* Users table */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/30">
                <th className="text-left text-xs uppercase tracking-wider text-foreground/50 font-semibold px-6 py-4">Utilisateur</th>
                <th className="text-left text-xs uppercase tracking-wider text-foreground/50 font-semibold px-6 py-4">Rôle</th>
                {/* Colonne « Activité » (réservations, favoris) masquée pour la première version : pour la remettre, rajouter cet en-tête et une cellule affichant u._count.bookings et u._count.favoriteProducts */}
                <th className="text-left text-xs uppercase tracking-wider text-foreground/50 font-semibold px-6 py-4 hidden lg:table-cell">Inscrit le</th>
                <th className="text-left text-xs uppercase tracking-wider text-foreground/50 font-semibold px-6 py-4">Dernière connexion</th>
                <th className="text-right text-xs uppercase tracking-wider text-foreground/50 font-semibold px-6 py-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u, index) => (
                <tr key={u.id} className={`border-b border-white/15 last:border-0 transition-colors ${
                  !u.isActive ? "opacity-50" : "hover:bg-white/20"
                }`}>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-white/60">
                          <img
                            src={u.avatarUrl || AVATAR_PAR_DEFAUT}
                            alt={`${u.firstName} ${u.lastName}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${u.isActive ? "bg-green-400" : "bg-gray-300"}`}></span>
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{u.firstName} {u.lastName}</p>
                        <p className="text-foreground/50 text-xs">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <RoleSelector 
                      currentRoles={u.role} 
                      onSave={(newRoles) => changeRole(u.id, newRoles)} 
                      disabled={actionLoading === u.id}
                      openUpwards={index >= Math.max(0, filteredUsers.length - 2) && filteredUsers.length > 2}
                    />
                  </td>
                  <td className="px-6 py-4 hidden lg:table-cell">
                    <span className="text-foreground/50 text-xs">
                      {new Date(u.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      onClick={() => ouvrirActivite(u)}
                      className="text-xs font-semibold text-purple-700 hover:underline cursor-pointer text-left"
                      title="Voir l'historique de connexion et les jeux utilisés"
                    >
                      {u.derniereConnexion ? formatDansFuseau(u.derniereConnexion, u.timezone) : "Jamais"}
                    </button>
                  </td>
                  <td className="px-6 py-4">
                    {/* Pas de désactivation ni de suppression d'un compte admin */}
                    {!aRole(u.role, "admin") && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => toggleActive(u.id, u.isActive)}
                        disabled={actionLoading === u.id}
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          u.isActive
                            ? "hover:bg-yellow-50 text-yellow-600"
                            : "hover:bg-green-50 text-green-600"
                        }`}
                        title={u.isActive ? "Désactiver" : "Activer"}
                      >
                        {u.isActive ? (
                          <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                          </svg>
                        ) : (
                          <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        )}
                      </button>
                      <button
                        onClick={() => deleteUser(u.id, `${u.firstName} ${u.lastName}`)}
                        disabled={actionLoading === u.id}
                        className="p-2 rounded-xl hover:bg-red-50 text-foreground/40 hover:text-[var(--color-SOREA-Red)] transition-colors cursor-pointer"
                        title="Supprimer"
                      >
                        <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredUsers.length === 0 && (
          <div className="p-10 text-center text-foreground/50">
            Aucun utilisateur trouvé.
          </div>
        )}
      </div>

      {/* Fenêtre : activité d'une utilisatrice (historique de connexion + jeux) */}
      {activiteUser && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
          onClick={() => setActiviteUser(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-5">
              <div>
                <h3 className="text-lg font-bold section-title">
                  {activiteUser.firstName} {activiteUser.lastName}
                </h3>
                <p className="text-foreground/50 text-xs">{activiteUser.email}</p>
              </div>
              <button
                onClick={() => setActiviteUser(null)}
                className="text-foreground/40 hover:text-foreground cursor-pointer text-xl leading-none px-1"
                title="Fermer"
              >
                ✕
              </button>
            </div>

            {activiteLoading ? (
              <div className="flex items-center justify-center py-10">
                <div className="w-8 h-8 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin"></div>
              </div>
            ) : activite ? (
              <div className="space-y-6">
                {/* Jeux utilisés */}
                <section>
                  <h4 className="text-sm font-bold mb-2">Jeux utilisés</h4>
                  {activite.jeux.length ? (
                    <ul className="space-y-1.5">
                      {activite.jeux.map((j) => {
                        const plusUtilise = j.game === activite.jeuLePlusUtilise;
                        return (
                          <li key={j.game} className="flex items-center justify-between text-sm">
                            <span className={plusUtilise ? "font-bold text-purple-700" : ""}>
                              {LIBELLE_JEU[j.game] ?? j.game}
                              {plusUtilise && " ⭐ (le plus utilisé)"}
                            </span>
                            <span className="text-foreground/60">{j.n} fois</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-sm text-foreground/50">Aucun jeu utilisé pour l'instant.</p>
                  )}
                </section>

                {/* Historique de connexion */}
                <section>
                  <h4 className="text-sm font-bold mb-2">
                    Historique de connexion{" "}
                    <span className="font-normal text-foreground/50">(heure locale de l'utilisatrice)</span>
                  </h4>
                  {activite.connexions.length ? (
                    <ul className="space-y-1 max-h-60 overflow-y-auto pr-1">
                      {activite.connexions.map((c, i) => (
                        <li key={i} className="text-sm text-foreground/70 flex items-center justify-between gap-3">
                          <span>{formatDansFuseau(c.at, c.timezone)}</span>
                          <span className="text-foreground/40 text-xs shrink-0">{c.timezone}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-foreground/50">Aucune connexion enregistrée pour l'instant.</p>
                  )}
                </section>
              </div>
            ) : (
              <p className="text-sm text-[var(--color-SOREA-Red)]">Impossible de charger l'activité.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
