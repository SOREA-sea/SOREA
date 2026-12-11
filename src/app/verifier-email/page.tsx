import Navbar from "@/components/Navbar";
import ConfirmationEmail from "./ConfirmationEmail";

// Lien reçu par e-mail après l'inscription : /verifier-email?token=...
export default async function VerifierEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { token } = await searchParams;
  const jeton = typeof token === "string" && /^[a-f0-9]{64}$/.test(token) ? token : "";

  return (
    <div className="relative min-h-screen flex flex-col text-gray-800">
      <div className="w-full max-w-[1440px] px-6 lg:px-[96px] mx-auto pt-8">
        <Navbar />
      </div>
      <main className="flex-1 flex items-start justify-center px-4 py-20">
        <ConfirmationEmail token={jeton} />
      </main>
    </div>
  );
}
