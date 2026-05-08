import { prisma } from '../../core/database/prisma.service';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'meta-account';
}

export class MetaBrandResolver {
  static async ensureBrand(name: string, agency?: string | null) {
    const cleanName = name.trim() || 'Meta Account';
    const baseSlug = slugify(cleanName);

    const existing = await prisma.brand.findFirst({
      where: {
        OR: [
          { name: { equals: cleanName, mode: 'insensitive' } },
          { slug: baseSlug },
        ],
      },
    });
    if (existing) return existing;

    let slug = baseSlug;
    let suffix = 2;
    while (await prisma.brand.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    return prisma.brand.create({
      data: {
        name: cleanName,
        slug,
        agency: agency || null,
        active: true,
      },
    });
  }
}
