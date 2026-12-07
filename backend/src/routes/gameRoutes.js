import { Router } from 'express';
import { gameController } from '../controllers/gameController.js';
import eventRoutes from './eventRoutes.js';

const router = Router();
router.post('/', gameController.create);
router.get('/', gameController.list);
router.get('/:gameId', gameController.get);
router.delete('/:gameId', gameController.delete);
router.get('/:gameId/actions', gameController.actions);
router.post('/:gameId/actions', gameController.act);
router.use('/:gameId/events', eventRoutes);

export default router;
