// Info-bulle d'une carte verrouillée (roue ou challenge pas encore prêt), au survol de la carte :
// la carte doit porter la classe « group » (et être en position relative).
export default function InfoBulleBientot() {
  return (
    <div
      role="tooltip"
      className="absolute bottom-4 left-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-2xl bg-white/95 border border-purple-100 px-4 py-3 text-center shadow-xl pointer-events-none"
    >
      <p className="text-base font-bold text-[#5A37AC]">Ce challenge sera bientôt disponible !</p>
      <p className="mt-1 text-sm text-gray-600">Viens suivre notre progression sur nos réseaux sociaux ! 💜</p>
    </div>
  );
}
