// Donne le rôle admin à un compte déjà créé (inscription normale sur le site, e-mail vérifié).
// En ligne, le seed n'est jamais lancé (il crée un admin au mot de passe connu) : c'est ce script qui fait l'admin.
// Usage : node scripts/promouvoir-admin.js adresse@exemple.fr
const { PrismaClient } = require("@prisma/client");

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.error("Indique l'adresse e-mail du compte : node scripts/promouvoir-admin.js adresse@exemple.fr");
  process.exit(1);
}
const prisma = new PrismaClient();
prisma.user
  .update({ where: { email }, data: { role: "admin" } })
  .then((u) => console.log(`Le compte ${u.email} est maintenant admin.`))
  .catch(() => {
    console.error("Aucun compte avec cette adresse : inscris-toi d'abord sur le site.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
