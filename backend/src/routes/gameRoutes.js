import { Router } from 'express';
import { gameController as c } from '../controllers/gameController.js';
const router=Router();
router.post('/',c.create); router.get('/',c.list); router.get('/:gameId',c.get); router.delete('/:gameId',c.delete);
router.get('/:gameId/actions',c.actions); router.post('/:gameId/actions',c.act);
router.get('/:gameId/events/current',c.currentEvent); router.get('/:gameId/events',c.events); router.post('/:gameId/events/:eventId/choices',c.choose);
export default router;
