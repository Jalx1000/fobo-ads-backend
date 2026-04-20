import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function migrate() {
  console.log('🚀 Iniciando migración de datos de metrics a posts...');
  
  const oldPosts = await prisma.metric.findMany({
    where: { type: 'post' }
  });

  console.log(`🔍 Encontrados ${oldPosts.length} registros para migrar.`);

  for (const op of oldPosts) {
    try {
      await (prisma as any).post.upsert({
        where: { external_id: op.ad_id },
        update: {
          title: op.ad,
          content: op.content,
          author: 'PowerPlate Bolivia',
          type: 'post',
          status: 'published',
          image_url: op.image_url,
          permalink: op.permalink,
          published_at: new Date(op.date),
          impressions: op.impressions,
          reach: op.reach,
          engagements: op.conversions,
          engagement_rate: op.ctr,
          platform: op.platform,
          client: op.client
        },
        create: {
          external_id: op.ad_id!,
          source: op.source,
          platform: op.platform,
          client: op.client,
          title: op.ad,
          content: op.content,
          author: 'PowerPlate Bolivia',
          type: 'post',
          status: 'published',
          image_url: op.image_url,
          permalink: op.permalink,
          published_at: new Date(op.date),
          impressions: op.impressions,
          reach: op.reach,
          engagements: op.conversions,
          clicks: op.clicks,
          engagement_rate: op.ctr
        }
      });
      console.log(`✅ Migrado: ${op.ad_id}`);
    } catch (e: any) {
      console.error(`❌ Error migrando ${op.ad_id}: ${e.message}`);
    }
  }

  // Opcional: Borrar de la tabla metrics para limpiar
  // await prisma.metric.deleteMany({ where: { type: 'post' } });

  console.log('🏁 Migración completada.');
}

migrate()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
