import { Router } from 'express';
import games from './gameRoutes.js';
import { healthController } from '../controllers/healthController.js';
const router=Router(); router.get('/health',healthController); router.use('/games',games); export default router;
