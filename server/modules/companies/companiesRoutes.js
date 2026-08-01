const { Router } = require('express');
const companiesController = require('./companiesController');
const companiesValidator = require('./companiesValidator');

const router = Router();

router.get('/', (req, res) => companiesController.index(req, res));
router.get('/:id', (req, res) => companiesController.show(req, res));
router.post('/', companiesValidator.validateCreate, (req, res) => companiesController.store(req, res));
router.put('/:id', companiesValidator.validateUpdate, (req, res) => companiesController.update(req, res));
router.delete('/:id', (req, res) => companiesController.destroy(req, res));

module.exports = router;
