import type { FastifyInstance } from 'fastify';
import { loadFallbackVocabRows } from './vocab.fallback';
import { createVocabRepository } from './vocab.repository';
import { PackQuery, QuestionQuery } from './vocab.schema';
import { createVocabService } from './vocab.service';

/** prefix: /api/vocab — public read-only */
export async function vocabRoutes(app: FastifyInstance) {
  const service = createVocabService(createVocabRepository(app.prisma), undefined, {
    fallbackRows: () => loadFallbackVocabRows(),
    onFallback: (err) => app.log.warn({ err }, 'DB unavailable — serving vocab from 5,000-word JSON fallback'),
  });

  // GET /api/vocab/pack?level=1..5 — คลังคำสำหรับ mobile cache (Offline/Solo)
  app.get('/pack', async (request) => {
    const { level } = PackQuery.parse(request.query);
    return service.getPack(level);
  });

  // GET /api/vocab/question?level=3&excludeIds=a,b
  // ⚠️ Solo preview / debug เท่านั้น — response มีเฉลย (correctIndex)
  //    PvP จริงใช้ Socket.io `round:question` ที่ไม่ส่งเฉลยให้ client
  app.get('/question', async (request, reply) => {
    const query = QuestionQuery.parse(request.query);
    reply.header('cache-control', 'no-store');
    return service.getQuestion(query);
  });
}
