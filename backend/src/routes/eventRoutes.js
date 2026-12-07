import { Router } from 'express';
import { eventController } from '../controllers/eventController.js';

const router = Router({ mergeParams: true });
router.get('/', eventController.history);
router.get('/current', eventController.current);
router.post('/:eventId/choices', eventController.choose);

export default router;
