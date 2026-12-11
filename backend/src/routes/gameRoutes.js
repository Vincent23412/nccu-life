import { Router } from 'express';
import { gameController } from '../controllers/gameController.js';
import eventRoutes from './eventRoutes.js';

const router = Router();
router.param('gameId', (req, res, next, gameId) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_GAME_ID', message: 'gameId must be a UUID.' } });
  }
  return next();
});
router.post('/', gameController.create);
router.get('/', gameController.list);
router.get('/:gameId', gameController.get);
router.get('/:gameId/graduation', gameController.graduation);
router.delete('/:gameId', gameController.delete);
router.get('/:gameId/actions', gameController.actions);
router.post('/:gameId/actions', gameController.act);
router.post('/:gameId/narrative', gameController.narrative);
router.use('/:gameId/events', eventRoutes);

export default router;
