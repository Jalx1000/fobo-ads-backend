import { prisma } from '../core/database/prisma.service';

const brands = [
  // FOBO
  { name: 'KOLBERG CLÁSICOS',   slug: 'kolberg-clasicos',   agency: 'FOBO' },
  { name: 'KOLBERG ÍCONOS',     slug: 'kolberg-iconos',     agency: 'FOBO' },
  { name: 'IMPRIMIR',           slug: 'imprimir',           agency: 'FOBO' },
  { name: 'CLÍNICA FOIANINI',   slug: 'clinica-foianini',   agency: 'FOBO' },
  { name: 'UMO',                slug: 'umo',                agency: 'FOBO' },
  { name: 'POWER PLATE',        slug: 'power-plate',        agency: 'FOBO' },
  { name: 'COLOSSUS',           slug: 'colossus',           agency: 'FOBO' },
  { name: 'FESTINA',            slug: 'festina',            agency: 'FOBO' },
  { name: 'UPTOWN',             slug: 'uptown',             agency: 'FOBO' },
  { name: 'TECNOPOR',           slug: 'tecnopor',           agency: 'FOBO' },
  // SOFOPOLIS
  { name: 'BAGÓ REFRIANEX',     slug: 'bago-refrianex',     agency: 'SOFOPOLIS' },
  { name: 'BAGÓ COLNATUR',      slug: 'bago-colnatur',      agency: 'SOFOPOLIS' },
  { name: 'BAGÓ VEROTONIL',     slug: 'bago-verotonil',     agency: 'SOFOPOLIS' },
  { name: 'BAGÓ TOCEX',         slug: 'bago-tocex',         agency: 'SOFOPOLIS' },
  { name: 'BAGÓ AXIÓN',         slug: 'bago-axion',         agency: 'SOFOPOLIS' },
  { name: 'FDS',                slug: 'fds',                agency: 'SOFOPOLIS' },
  { name: 'SGS',                slug: 'sgs',                agency: 'SOFOPOLIS' },
  { name: 'SAFI-MERCANTIL',     slug: 'safi-mercantil',     agency: 'SOFOPOLIS' },
];

async function main() {
  console.log(`Insertando ${brands.length} marcas...`);
  for (const brand of brands) {
    await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name, agency: brand.agency },
      create: brand,
    });
    console.log(`  ✓ ${brand.name}`);
  }
  console.log('Seed completado.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
