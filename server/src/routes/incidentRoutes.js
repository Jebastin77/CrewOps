import { Router } from 'express'
import * as controller from '../controllers/incidentController.js'

const router = Router()

router.get('/dashboard', controller.dashboard)
router.post('/alerts', controller.ingest)
router.route('/incidents').get(controller.list).post(controller.create)
router.route('/incidents/:id').get(controller.get).patch(controller.update).delete(controller.remove)

export default router
